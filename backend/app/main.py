import logging
from fastapi import FastAPI, Depends, HTTPException, status, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text
import os

from backend.app.core.config import settings
from backend.app.core.database import Base, engine, get_db
from backend.app.schemas.repository import RepositoryCreate, RepositoryResponse, RepositoryTreeNode
from backend.app.services.repository_service import RepositoryService
from backend.app.models.repository import RepositoryModel
from backend.app.services.memory_service import MemoryService
from backend.app.services.evidence_service import EvidenceService
from backend.app.models.db_models import ComponentModel, RelationshipModel, DependencyModel, EvidenceModel, KnowledgeItemModel, WebcmdWorkflowModel, IncidentModel

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s"
)
logger = logging.getLogger("archaeon")

# Ensure database tables and pgvector extension are created
try:
    with engine.connect() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
        conn.commit()
    logger.info("pgvector extension verified or created.")
except Exception as e:
    logger.warning(f"Error creating pgvector extension (SQLite fallback or permission): {e}")

try:
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables created or verified.")
except Exception as e:
    logger.error(f"Error creating database tables: {e}")

app = FastAPI(
    title="ARCHAEON Backend",
    description="Autonomous Software Archaeology, Research, and Debugging Agent Core API",
    version="0.1.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health", status_code=status.HTTP_200_OK)
def health_check():
    """
    Service health check endpoint.
    """
    return {
        "status": "healthy",
        "service": "archaeon-backend"
    }

@app.post("/repositories", response_model=RepositoryResponse, status_code=status.HTTP_201_CREATED)
def ingest_repository(payload: RepositoryCreate, db: Session = Depends(get_db)):
    """
    Ingest and analyze a local repository path.
    """
    logger.info(f"Ingesting repository path: {payload.path}")
    
    # Path validations
    if not os.path.exists(payload.path):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"The path does not exist: {payload.path}"
        )
    if not os.path.isdir(payload.path):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"The path is not a directory: {payload.path}"
        )
        
    try:
        repo = RepositoryService.ingest_repository(db, payload.path)
        if repo.status == "failed":
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Scanning failed: {repo.error_message}"
            )
        return repo
    except Exception as e:
        logger.error(f"Error ingesting repository: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@app.get("/repositories", response_model=list[RepositoryResponse])
def list_repositories(db: Session = Depends(get_db)):
    """
    List all ingested repositories.
    """
    return RepositoryService.get_repositories(db)

@app.get("/repositories/{repository_id}", response_model=RepositoryResponse)
def get_repository(repository_id: int, db: Session = Depends(get_db)):
    """
    Get metadata for a single repository.
    """
    repo = RepositoryService.get_repository(db, repository_id)
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository with ID {repository_id} not found"
        )
    return repo

@app.get("/repositories/{repository_id}/tree", response_model=dict)
def get_repository_tree(repository_id: int, db: Session = Depends(get_db)):
    """
    Get the directory tree for a repository.
    """
    repo = RepositoryService.get_repository(db, repository_id)
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository with ID {repository_id} not found"
        )
    return repo.directory_tree

@app.get("/repositories/{repository_id}/file", response_model=dict)
def get_file_analysis(repository_id: int, path: str, db: Session = Depends(get_db)):
    """
    Retrieve AST analysis for a specific file in the repository.
    """
    repo = RepositoryService.get_repository(db, repository_id)
    if not repo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Repository with ID {repository_id} not found"
        )
    
    # Normalize paths
    normalized_file = path.replace("\\", "/")
    analysis = repo.file_analysis_cache.get(normalized_file)
    
    if not analysis:
        # Check if file exists relative to repo
        abs_path = os.path.join(repo.path, normalized_file)
        if os.path.exists(abs_path) and os.path.isfile(abs_path):
            # Safe path check
            if not os.path.commonpath([os.path.realpath(repo.path), os.path.realpath(abs_path)]) == os.path.realpath(repo.path):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access outside repository root is prohibited."
                )
            # Not cached or not Python/JS/TS, return empty stats
            try:
                with open(abs_path, "r", encoding="utf-8", errors="ignore") as f:
                    loc = len(f.readlines())
                return {"imports": [], "functions": [], "classes": [], "exports": [], "lines_of_code": loc}
            except Exception:
                return {"imports": [], "functions": [], "classes": [], "exports": [], "lines_of_code": 0}
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File not found or has no analysis: {path}"
        )
    return analysis

# ==========================================
# PHASE 2 ENHANCED ENDPOINTS
# ==========================================

async def run_agent_pipeline(repository_id: int):
    """
    Background worker that runs all Phase 2 agents in sequence.
    """
    from backend.app.core.database import SessionLocal
    db = SessionLocal()
    try:
        repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
        if not repo:
            return
            
        # 1. Clear previous analyses
        MemoryService.clear_previous_analysis(db, repository_id)
        
        # 2. Run Repository Explorer
        repo.explorer_status = "IN_PROGRESS"
        repo.agent_activity_summary = "Repository Explorer is scanning project languages and frameworks..."
        db.commit()
        
        from backend.app.agents.repository_explorer import RepositoryExplorer
        explorer_output = await RepositoryExplorer.explore(repo)
        
        # Store explorer evidence & knowledge
        for item in explorer_output.items:
            ev_id = f"ev_explorer_{item.name.replace(' ', '_').lower()[:15]}"
            EvidenceService.create_evidence(
                db=db,
                repository_id=repository_id,
                source_type="CONFIGURATION" if item.category == "configuration_files" else "LOCAL_CODE",
                source_reference=item.name,
                content=f"Explorer identified {item.category} item '{item.name}' as {item.type} with confidence {item.confidence}. Evidence: {item.evidence}",
                reliability=item.confidence,
                source="repository_explorer",
                confidence=item.confidence,
                evidence_id=ev_id
            )
            
            MemoryService.store_knowledge_item(
                db=db,
                repository_id=repository_id,
                key=item.name,
                value={"category": item.category, "type": item.type, "evidence": item.evidence},
                type=item.category,
                source="repository_explorer",
                confidence=item.confidence
            )
            
        repo.explorer_status = "COMPLETE"
        repo.agent_activity_summary = f"Explorer finished. Found {len(explorer_output.items)} items."
        db.commit()
        
        # 3. Run Dependency Analyzer
        repo.analyzer_status = "IN_PROGRESS"
        repo.agent_activity_summary = "Dependency Analyzer is tracing module imports and API calls..."
        db.commit()
        
        from backend.app.agents.dependency_analyzer import DependencyAnalyzer
        dep_output = DependencyAnalyzer.analyze(repo)
        
        # Store dependencies & evidence
        for dep in dep_output.dependencies:
            MemoryService.store_dependency(
                db=db,
                repository_id=repository_id,
                source_file=dep.source_file,
                target_file=dep.target,
                type=dep.type,
                source="dependency_analyzer",
                confidence=1.0
            )
            
            EvidenceService.create_evidence(
                db=db,
                repository_id=repository_id,
                source_type="DEPENDENCY_ANALYSIS",
                source_reference=f"{dep.source_file} -> {dep.target}",
                content=f"Dependency found: {dep.source_file} depends on {dep.target} of type {dep.type}. Code evidence: {dep.evidence}",
                reliability=1.0,
                source="dependency_analyzer",
                confidence=1.0
            )
            
        repo.analyzer_status = "COMPLETE"
        repo.agent_activity_summary = f"Dependency Analyzer finished. Mapped {len(dep_output.dependencies)} dependencies."
        db.commit()
        
        # 4. Run Architecture Mapper
        repo.mapper_status = "IN_PROGRESS"
        repo.agent_activity_summary = "Architecture Mapper is synthesizing software components..."
        db.commit()
        
        from backend.app.agents.architecture_mapper import ArchitectureMapper
        arch_output = await ArchitectureMapper.map_architecture(repo, explorer_output, dep_output)
        
        # Store components
        for node in arch_output.nodes:
            # Generate evidence for component existence
            ev_id = f"ev_comp_{node.name.replace(' ', '_').lower()[:15]}"
            EvidenceService.create_evidence(
                db=db,
                repository_id=repository_id,
                source_type="MEMORY",
                source_reference=node.name,
                content=f"Component '{node.name}' identified. Responsibility: {node.responsibility}",
                reliability=node.confidence,
                source="architecture_mapper",
                confidence=node.confidence,
                evidence_id=ev_id
            )
            
            MemoryService.store_component(
                db=db,
                repository_id=repository_id,
                name=node.name,
                type=node.type,
                responsibility=node.responsibility,
                verified_facts=[],
                inferences=[],
                assumptions=[],
                unknowns=[],
                source="architecture_mapper",
                confidence=node.confidence
            )
            
        # Store relationships
        for edge in arch_output.edges:
            ev_id = f"ev_edge_{edge.source.replace(' ', '_').lower()[:8]}_{edge.target.replace(' ', '_').lower()[:8]}"
            EvidenceService.create_evidence(
                db=db,
                repository_id=repository_id,
                source_type="DEPENDENCY_ANALYSIS",
                source_reference=f"{edge.source} -> {edge.target}",
                content=f"Relationship verified: {edge.source} {edge.type} {edge.target}. {edge.evidence}",
                reliability=edge.confidence,
                source="architecture_mapper",
                confidence=edge.confidence,
                evidence_id=ev_id
            )
            
            MemoryService.store_relationship(
                db=db,
                repository_id=repository_id,
                source_component_name=edge.source,
                target_component_name=edge.target,
                type=edge.type,
                source="architecture_mapper",
                confidence=edge.confidence,
                evidence_ids=[ev_id]
            )
            
        repo.mapper_status = "COMPLETE"
        repo.agent_activity_summary = f"Architecture Mapper finished. Mapped {len(arch_output.nodes)} components."
        db.commit()
        
        # 5. Run Code Intent Agent
        repo.intent_status = "IN_PROGRESS"
        repo.agent_activity_summary = "Code Intent Agent is verifying subsystem responsibilities..."
        db.commit()
        
        from backend.app.agents.code_intent import CodeIntentAgent
        components_to_analyze = db.query(ComponentModel).filter(ComponentModel.repository_id == repository_id).all()
        
        for comp in components_to_analyze:
            associated_files = []
            for filepath in repo.file_analysis_cache.keys():
                if comp.name.lower() in filepath.lower() or (comp.type == "frontend" and "frontend" in filepath.lower()) or (comp.type == "backend" and "backend" in filepath.lower()):
                    associated_files.append(filepath)
                    
            intent_out = await CodeIntentAgent.analyze_component(repo, comp.name, comp.type, associated_files)
            
            comp.responsibility = intent_out.responsibility
            comp.verified_facts = intent_out.verified_facts
            comp.inferences = intent_out.inferences
            comp.assumptions = intent_out.assumptions
            comp.unknowns = intent_out.unknowns
            comp.confidence = intent_out.confidence
            comp.source = "code_intent"
            db.commit()
            
            # Store intent evidence
            ev_id = f"ev_intent_{comp.name.replace(' ', '_').lower()[:15]}"
            EvidenceService.create_evidence(
                db=db,
                repository_id=repository_id,
                source_type="LOCAL_CODE",
                source_reference=comp.name,
                content=f"Code intent agent determined responsibility: '{intent_out.responsibility}' with confidence {intent_out.confidence}.",
                reliability=intent_out.confidence,
                source="code_intent",
                confidence=intent_out.confidence,
                evidence_id=ev_id
            )
            
        repo.intent_status = "COMPLETE"
        repo.status = "completed"
        
        # Determine concise real status summary:
        backend_node = next((n for n in arch_output.nodes if n.type == "backend"), None)
        packages_count = sum(1 for d in dep_output.dependencies if d.type == "package")
        imports_count = sum(1 for d in dep_output.dependencies if d.type == "import")
        
        if backend_node:
            summary_msg = f"Detected a FastAPI backend with {imports_count} internal module paths, {packages_count} package dependencies, and {len(arch_output.nodes)} main architectural components."
        else:
            summary_msg = f"Completed analysis. Mapped {len(arch_output.nodes)} components, {imports_count} module files, and {packages_count} third-party dependencies."
            
        repo.agent_activity_summary = summary_msg
        db.commit()
        
    except Exception as e:
        logger.error(f"Error in background agent pipeline: {e}", exc_info=True)
        try:
            repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
            if repo:
                repo.status = "failed"
                repo.error_message = str(e)
                if repo.explorer_status == "IN_PROGRESS": repo.explorer_status = "FAILED"
                if repo.analyzer_status == "IN_PROGRESS": repo.analyzer_status = "FAILED"
                if repo.mapper_status == "IN_PROGRESS": repo.mapper_status = "FAILED"
                if repo.intent_status == "IN_PROGRESS": repo.intent_status = "FAILED"
                repo.agent_activity_summary = f"Pipeline execution failed: {str(e)[:100]}"
                db.commit()
        except Exception:
            pass
    finally:
        db.close()


@app.post("/repositories/{repository_id}/analyze")
def analyze_repository(
    repository_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Triggers background architectural and intent analysis of the repository.
    """
    repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
        
    repo.status = "analyzing"
    repo.explorer_status = "PENDING"
    repo.analyzer_status = "PENDING"
    repo.mapper_status = "PENDING"
    repo.intent_status = "PENDING"
    repo.agent_activity_summary = "Initializing agent intelligence matrix..."
    db.commit()
    
    background_tasks.add_task(run_agent_pipeline, repository_id)
    return {"status": "started", "repository_id": repository_id}


@app.get("/repositories/{repository_id}/architecture")
def get_repository_architecture(repository_id: int, db: Session = Depends(get_db)):
    """
    Retrieve nodes and edges for React Flow representation.
    """
    repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
    return MemoryService.get_architecture(db, repository_id)


@app.get("/repositories/{repository_id}/knowledge")
def get_repository_knowledge(repository_id: int, db: Session = Depends(get_db)):
    """
    Retrieve structured knowledge items for display.
    """
    repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
    return MemoryService.get_knowledge(db, repository_id)


@app.get("/repositories/{repository_id}/evidence")
def get_repository_evidence(repository_id: int, db: Session = Depends(get_db)):
    """
    Retrieve collected evidence for the repository.
    """
    repo = db.query(RepositoryModel).filter(RepositoryModel.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
    return EvidenceService.get_evidence_by_repo(db, repository_id)

# ==========================================
# PHASE 3 & 4 REST API ENDPOINTS
# ==========================================

from pydantic import BaseModel
from typing import List, Optional
from backend.app.services.webcmd_service import WebcmdService
from backend.app.agents.incident_agent import IncidentAgent
from backend.app.services.workflow_stream_service import WorkflowStreamService

class WebcmdRun(BaseModel):
    args: List[str]
    goal: str

class IncidentCreate(BaseModel):
    repository_id: int
    title: str
    description: str
    logs: Optional[str] = None
    stack_trace: Optional[str] = None
    test_output: Optional[str] = None

@app.get("/repositories/{repository_id}/webcmd/status")
def get_webcmd_status(repository_id: int):
    """
    Get Webcmd CLI installation and command availability metadata.
    """
    installed = WebcmdService.check_installation()
    version = WebcmdService.detect_version()
    meta = WebcmdService.inspect_available_commands()
    return {
        "installed": installed,
        "version": version,
        "adapters": meta.get("site_adapters", []),
        "external_clis": meta.get("external_clis", []),
        "commands": meta.get("commands", {})
    }

@app.get("/repositories/{repository_id}/webcmd/workflows")
def get_webcmd_workflows(repository_id: int, db: Session = Depends(get_db)):
    """
    List reusable workflows saved during research planner loops.
    """
    return db.query(WebcmdWorkflowModel).filter(WebcmdWorkflowModel.repository_id == repository_id).all()

@app.get("/repositories/{repository_id}/webcmd/history")
def get_webcmd_history(repository_id: int):
    """
    List active running and historical Webcmd command executions across the project.
    """
    return WebcmdService.get_execution_history(repository_id)

@app.post("/repositories/{repository_id}/webcmd/run")
def run_webcmd_command(repository_id: int, payload: WebcmdRun, db: Session = Depends(get_db)):
    """
    Direct console execution helper to test run Webcmd queries safely.
    """
    res = WebcmdService.execute_command(
        args=payload.args,
        db=db,
        repository_id=repository_id,
        workflow_goal=payload.goal
    )
    return res

@app.post("/incidents")
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)):
    """
    Submit a new incident for mapping and investigation.
    """
    repo = db.query(RepositoryModel).filter(RepositoryModel.id == payload.repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found")
        
    incident = IncidentModel(
        repository_id=payload.repository_id,
        title=payload.title,
        description=payload.description,
        logs=payload.logs,
        stack_trace=payload.stack_trace,
        test_output=payload.test_output,
        status="open",
        workflow_status="IDLE",
        source="user_submission",
        confidence=1.0
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident

@app.get("/incidents")
def list_incidents(db: Session = Depends(get_db)):
    """
    List all submitted incidents.
    """
    return db.query(IncidentModel).all()

@app.get("/incidents/{id}")
def get_incident(id: int, db: Session = Depends(get_db)):
    """
    Retrieve details for a single incident.
    """
    incident = db.query(IncidentModel).filter(IncidentModel.id == id).first()
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident

async def run_incident_investigation(incident_id: int):
    """
    Background worker to run incident agent mapping.
    """
    from backend.app.core.database import SessionLocal
    db_session = SessionLocal()
    try:
        await IncidentAgent.investigate_incident(db_session, incident_id)
    finally:
        db_session.close()

@app.post("/incidents/{id}/investigate")
def investigate_incident(id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """
    Kick off automated agent tracing and Webcmd research mapping for the incident.
    """
    incident = db.query(IncidentModel).filter(IncidentModel.id == id).first()
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
        
    incident.status = "investigating"
    incident.workflow_status = "ANALYZING"
    db.commit()
    
    background_tasks.add_task(run_incident_investigation, id)
    return {"status": "started", "incident_id": id}

@app.get("/workflows/{incident_id}/stream")
async def stream_workflow_events(incident_id: int):
    """
    Server-Sent Events (SSE) streaming endpoint for live workflow tracing.
    """
    from fastapi.responses import StreamingResponse
    workflow_id = f"wf_incident_{incident_id}"
    return StreamingResponse(
        WorkflowStreamService.subscribe(workflow_id),
        media_type="text/event-stream"
    )

@app.post("/incidents/{id}/approve-fix")
async def approve_fix_plan(id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """
    Approve the proposed patch and trigger the Test Agent verification run in the background.
    """
    incident = db.query(IncidentModel).filter(IncidentModel.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident.fix_plan_status = "APPROVED"
    incident.workflow_status = "TESTING"
    db.commit()
    
    wf_id = f"wf_incident_{id}"
    await WorkflowStreamService.publish_event(
        workflow_id=wf_id,
        event_type="TEST_STARTED",
        status="TESTING",
        message="Developer approved fix. Test Agent initiating safe pytest verification runs."
    )
    
    background_tasks.add_task(run_verification_testing, id)
    return {"status": "approved", "incident_id": id}

@app.post("/incidents/{id}/reject-fix")
async def reject_fix_plan(id: int, db: Session = Depends(get_db)):
    """
    Reject the proposed fix plan.
    """
    incident = db.query(IncidentModel).filter(IncidentModel.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident.fix_plan_status = "REJECTED"
    incident.workflow_status = "FAILED"
    db.commit()
    
    wf_id = f"wf_incident_{id}"
    await WorkflowStreamService.publish_event(
        workflow_id=wf_id,
        event_type="FIX_AWAITING_APPROVAL",
        status="FAILED",
        message="Proposed fix plan was rejected by the developer. Debugging cycle stopped."
    )
    return {"status": "rejected", "incident_id": id}

async def run_verification_testing(incident_id: int):
    """
    Trigger pytest verification and capture results in the database.
    """
    from backend.app.core.database import SessionLocal
    from backend.app.agents.test_agent import TestAgent
    
    db_session = SessionLocal()
    try:
        incident = db_session.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
        repo = db_session.query(RepositoryModel).filter(RepositoryModel.id == incident.repository_id).first()
        
        fix_plan = incident.fix_plan or {}
        tests_required = fix_plan.get("tests_required", [])
        
        test_out = TestAgent.run_verification_tests(
            workspace_path=repo.path,
            tests_required=tests_required
        )
        
        incident.test_results = test_out.model_dump()
        wf_id = f"wf_incident_{incident_id}"
        
        if test_out.status == "PASS":
            incident.status = "resolved"
            incident.workflow_status = "COMPLETED"
            incident.resolution_summary = (
                f"{incident.resolution_summary or ''}\n\n[Verification Update] Verification tests passed successfully. "
                f"Patched behavior confirmed. Suggested followups: {', '.join(test_out.suggested_missing_tests)}"
            )
            db_session.commit()
            
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="TEST_COMPLETED",
                status="COMPLETED",
                message="All verification test files passed successfully. Incident resolved."
            )
        else:
            incident.status = "failed"
            incident.workflow_status = "FAILED"
            incident.resolution_summary = (
                f"{incident.resolution_summary or ''}\n\n[Verification Update] Verification tests failed. "
                f"Status: {test_out.status}. Regressions: {', '.join(test_out.detected_regressions)}"
            )
            db_session.commit()
            
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="TEST_COMPLETED",
                status="FAILED",
                message=f"Verification tests failed with status {test_out.status}."
            )
            
    except Exception as e:
        logger.error(f"Error in background test runner: {e}")
    finally:
        db_session.close()
