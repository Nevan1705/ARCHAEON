from sqlalchemy import Column, Integer, String, DateTime, JSON, ForeignKey, Float, Text, text
from sqlalchemy.orm import relationship
from datetime import datetime
from backend.app.core.database import Base
from pgvector.sqlalchemy import Vector

class RepositoryModel(Base):
    __tablename__ = "repositories"
    __table_args__ = {'extend_existing': True}

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    path = Column(String, unique=True, index=True)
    status = Column(String, default="pending")  # pending, scanning, ready, failed, analyzing, completed
    file_count = Column(Integer, default=0)
    languages = Column(JSON, default=dict)  # dict: language -> file_count
    directory_tree = Column(JSON, default=dict)  # structured directory tree
    configuration_files = Column(JSON, default=list)  # list of paths
    test_directories = Column(JSON, default=list)  # list of paths
    file_analysis_cache = Column(JSON, default=dict)  # dict: file_path -> FileAnalysisDetails
    
    # Track completion status of individual agents
    scanner_status = Column(String, default="COMPLETE")   # Scanner runs in ingestion, so it's COMPLETE if ready
    explorer_status = Column(String, default="PENDING")   # PENDING, IN_PROGRESS, COMPLETE, FAILED
    analyzer_status = Column(String, default="PENDING")   # PENDING, IN_PROGRESS, COMPLETE, FAILED
    mapper_status = Column(String, default="PENDING")     # PENDING, IN_PROGRESS, COMPLETE, FAILED
    intent_status = Column(String, default="PENDING")     # PENDING, IN_PROGRESS, COMPLETE, FAILED
    
    # Current summary activity log
    agent_activity_summary = Column(Text, default="Repository scanning complete.")
    
    created_at = Column(DateTime, default=datetime.utcnow)
    error_message = Column(String, nullable=True)

class ComponentModel(Base):
    __tablename__ = "components"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    name = Column(String, index=True, nullable=False)
    type = Column(String, nullable=False)  # frontend, backend, services, modules, databases, workers, queues, external APIs
    responsibility = Column(Text, nullable=True)
    
    # Details lists for Code Intent and Explorer Agent
    verified_facts = Column(JSON, default=list)
    inferences = Column(JSON, default=list)
    assumptions = Column(JSON, default=list)
    unknowns = Column(JSON, default=list)
    
    # Mandatory common fields
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    
    # Embedding support using pgvector
    embedding = Column(Vector(384), nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class RelationshipModel(Base):
    __tablename__ = "relationships"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    
    # Names or IDs of components
    source_component_name = Column(String, nullable=False)
    target_component_name = Column(String, nullable=False)
    type = Column(String, nullable=False)  # calls, reads, writes, depends_on, hosts
    
    # Mandatory common fields
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    
    # List of supporting evidence IDs (as string references or JSON array)
    evidence_ids = Column(JSON, default=list)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class DependencyModel(Base):
    __tablename__ = "dependencies"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    
    source_file = Column(String, nullable=False)
    target_file = Column(String, nullable=False)  # file name or third-party package name
    type = Column(String, nullable=False)  # import, package, service, db, api
    
    # Mandatory common fields
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class EvidenceModel(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    evidence_id = Column(String, unique=True, index=True, nullable=False)
    source_type = Column(String, nullable=False)  # LOCAL_CODE, CONFIGURATION, DEPENDENCY_ANALYSIS, MEMORY
    source_reference = Column(String, nullable=False)  # e.g., "package.json", "main.py:L10"
    content = Column(Text, nullable=False)
    reliability = Column(Float, default=1.0)
    
    # Mandatory common fields
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class KnowledgeItemModel(Base):
    __tablename__ = "knowledge_items"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    
    key = Column(String, index=True, nullable=False)
    value = Column(JSON, nullable=False)
    type = Column(String, nullable=False)  # framework, entry_point, directory, config, summary, etc.
    
    # Mandatory common fields
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class WebcmdWorkflowModel(Base):
    __tablename__ = "webcmd_workflows"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    
    workflow_id = Column(String, unique=True, index=True, nullable=False)
    surface = Column(String, nullable=False)  # e.g., "hackernews", "web"
    goal = Column(String, nullable=False)  # e.g., "search stories about otel"
    command = Column(JSON, nullable=False)  # e.g. ["web", "fetch", "--url", "https://example.com"]
    input_schema = Column(JSON, nullable=True)
    output_schema = Column(JSON, nullable=True)
    verification_status = Column(String, default="verified")  # verified, failed
    last_used_at = Column(DateTime, default=datetime.utcnow)

    # Common metadata
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class IncidentModel(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False)
    
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    logs = Column(Text, nullable=True)
    stack_trace = Column(Text, nullable=True)
    test_output = Column(Text, nullable=True)
    
    status = Column(String, default="open")  # open, investigating, resolved, failed
    
    # Analysis results
    affected_components = Column(JSON, default=list)
    architecture_context = Column(JSON, default=dict)
    dependencies = Column(JSON, default=list)
    evidence_collected = Column(JSON, default=list)
    research_questions = Column(JSON, default=list)
    resolution_summary = Column(Text, nullable=True)

    # Phase 4 debugging lifecycle additions
    workflow_status = Column(String, default="IDLE")  # IDLE, ANALYZING, RESEARCHING, DEBUGGING, TESTING, AWAITING_APPROVAL, COMPLETED, FAILED
    hypotheses = Column(JSON, default=list)
    root_cause_state = Column(String, nullable=True)  # VERIFIED, HIGH_CONFIDENCE, INSUFFICIENT_EVIDENCE, REJECTED
    root_cause_summary = Column(Text, nullable=True)
    fix_plan = Column(JSON, nullable=True)
    fix_plan_status = Column(String, default="DRAFT")  # DRAFT, AWAITING_APPROVAL, APPROVED, REJECTED
    test_results = Column(JSON, nullable=True)

    # Common metadata
    source = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
