from sqlalchemy.orm import Session
import logging
from datetime import datetime

from backend.app.models.db_models import (
    IncidentModel, RepositoryModel, ComponentModel, DependencyModel, EvidenceModel
)
from backend.app.agents.knowledge_gap import KnowledgeGapDetector
from backend.app.agents.research_planner import ResearchPlanner
from backend.app.services.webcmd_service import WebcmdService
from backend.app.services.evidence_service import EvidenceService
from backend.app.services.workflow_stream_service import WorkflowStreamService

# Phase 4 Agents
from backend.app.agents.hypothesis_agent import HypothesisAgent
from backend.app.agents.root_cause_agent import RootCauseAgent
from backend.app.agents.fix_planner import FixPlanner

logger = logging.getLogger("archaeon.incident_agent")

class IncidentAgent:
    @staticmethod
    async def investigate_incident(db: Session, incident_id: int) -> IncidentModel:
        """
        Investigate a submitted incident: match components, trace dependencies, detect gaps,
        run research via Webcmd if needed, generate hypotheses, evaluate root cause,
        design a fix plan, and wait for human approval. Emits workflow events in real time.
        """
        incident = db.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
        if not incident:
            logger.error(f"Incident with ID {incident_id} not found.")
            return None
            
        repo = db.query(RepositoryModel).filter(RepositoryModel.id == incident.repository_id).first()
        if not repo:
            logger.error(f"Repository with ID {incident.repository_id} not found.")
            incident.status = "failed"
            incident.workflow_status = "FAILED"
            db.commit()
            return incident
            
        wf_id = f"wf_incident_{incident.id}"
        
        # Start Analysis
        incident.status = "investigating"
        incident.workflow_status = "ANALYZING"
        db.commit()
        
        await WorkflowStreamService.publish_event(
            workflow_id=wf_id,
            event_type="AGENT_STARTED",
            status="ANALYZING",
            message="Incident Agent initiating component analysis and dependency tracing."
        )
        
        try:
            # 1. Identify Affected Components
            all_components = db.query(ComponentModel).filter(ComponentModel.repository_id == repo.id).all()
            affected = []
            
            content_bag = f"{incident.title} {incident.description} {incident.logs or ''} {incident.stack_trace or ''}".lower()
            for comp in all_components:
                if comp.name.lower() in content_bag or comp.type.lower() in content_bag:
                    affected.append(comp.name)
            
            file_cache = repo.file_analysis_cache or {}
            for filepath in file_cache.keys():
                if filepath.lower() in content_bag:
                    for comp in all_components:
                        if comp.name.lower() in filepath.lower() or (comp.type == "backend" and "backend" in filepath.lower()) or (comp.type == "frontend" and "frontend" in filepath.lower()):
                            affected.append(comp.name)
            
            affected = sorted(list(set(affected)))
            if not affected and all_components:
                backend_comp = next((c.name for c in all_components if c.type == "backend"), None)
                if backend_comp:
                    affected.append(backend_comp)
                    
            incident.affected_components = affected
            db.commit()
            
            for component_name in affected:
                await WorkflowStreamService.publish_event(
                    workflow_id=wf_id,
                    event_type="EVIDENCE_ADDED",
                    status="ANALYZING",
                    message=f"Failure context mapped to logical component: '{component_name}'"
                )
            
            # 2. Search Architecture & Dependencies
            matched_dependencies = []
            all_dependencies = db.query(DependencyModel).filter(DependencyModel.repository_id == repo.id).all()
            for comp_name in affected:
                for dep in all_dependencies:
                    if comp_name.lower() in dep.source_file.lower() or comp_name.lower() in dep.target_file.lower():
                        matched_dependencies.append({
                            "source_file": dep.source_file,
                            "target_file": dep.target_file,
                            "type": dep.type
                        })
            incident.dependencies = matched_dependencies
            db.commit()

            # 3. Collect Relevant Evidence
            local_evidence = db.query(EvidenceModel).filter(EvidenceModel.repository_id == repo.id).all()
            collected_ev = []
            for comp_name in affected:
                for ev in local_evidence:
                    if comp_name.lower() in ev.content.lower() or comp_name.lower() in ev.source_reference.lower():
                        collected_ev.append({
                            "evidence_id": ev.evidence_id,
                            "source_type": ev.source_type,
                            "content": ev.content
                        })
            incident.evidence_collected = collected_ev
            db.commit()

            # 4. Generate Hypotheses
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="AGENT_STARTED",
                status="DEBUGGING",
                message="Hypothesis Agent evaluating evidence logs to define failure possibilities."
            )
            incident.workflow_status = "DEBUGGING"
            db.commit()

            hypotheses = await HypothesisAgent.generate_hypotheses(repo, incident, collected_ev)
            incident.hypotheses = [h.model_dump() for h in hypotheses]
            db.commit()

            for h in hypotheses:
                await WorkflowStreamService.publish_event(
                    workflow_id=wf_id,
                    event_type="HYPOTHESIS_CREATED",
                    status="DEBUGGING",
                    message=f"Created Hypothesis {h.hypothesis_id}: '{h.description[:80]}...' (Confidence: {int(h.confidence*100)}%)"
                )

            # 5. Root Cause Evaluation Loop (Max 2 iterations to avoid infinite loops)
            loop_count = 0
            root_cause = None
            
            while loop_count < 2:
                loop_count += 1
                await WorkflowStreamService.publish_event(
                    workflow_id=wf_id,
                    event_type="AGENT_STARTED",
                    status="DEBUGGING",
                    message=f"Root Cause Agent comparing hypotheses against evidence (Iteration {loop_count})."
                )
                
                root_cause = await RootCauseAgent.analyze_root_cause(
                    repository=repo,
                    incident=incident,
                    hypotheses=incident.hypotheses,
                    evidence_list=incident.evidence_collected
                )
                
                if root_cause.state != "INSUFFICIENT_EVIDENCE":
                    break
                    
                # Insufficient evidence - trigger gap retrieval loop
                await WorkflowStreamService.publish_event(
                    workflow_id=wf_id,
                    event_type="RESEARCH_REQUIRED",
                    status="RESEARCHING",
                    message="Insufficient evidence. Launching documentation fetch and external research."
                )
                incident.workflow_status = "RESEARCHING"
                db.commit()
                
                gaps = await KnowledgeGapDetector.detect_gaps(
                    repository=repo,
                    incident_description=incident.description,
                    incident_logs=incident.logs or incident.stack_trace
                )
                incident.research_questions = [g.question for g in gaps]
                db.commit()
                
                reusable_commands = WebcmdService.inspect_available_commands()
                for gap in gaps:
                    if not gap.research_required:
                        continue
                        
                    plan = await ResearchPlanner.plan_research(
                        repository=repo,
                        question=gap.question,
                        available_commands=reusable_commands,
                        local_evidence_summary=f"Affected Components: {', '.join(affected)}",
                        memory_summary=f"Cached Evidence: {len(collected_ev)} items"
                    )
                    
                    if plan.source_type == "WEBCMD" and plan.existing_command_found:
                        url = "https://stripe.com/docs/webhooks/signatures"
                        args = ["web", "fetch", "--url", url, "-f", "json"]
                        goal = f"Retrieve signature verification docs from {url}"
                        
                        await WorkflowStreamService.publish_event(
                            workflow_id=wf_id,
                            event_type="AGENT_STARTED",
                            status="RESEARCHING",
                            message=f"Executing reusable Webcmd command: 'webcmd {' '.join(args)}'"
                        )
                        
                        res = WebcmdService.execute_command(
                            args=args,
                            db=db,
                            repository_id=repo.id,
                            workflow_goal=goal,
                            caller="Incident Agent"
                        )
                        
                        ev_id = f"ev_webcmd_{datetime.utcnow().strftime('%M%S')}"
                        evidence_content = (
                            f"Webcmd executed command: `webcmd {' '.join(args)}`. "
                            f"Connection status: {res.get('exit_code')}. "
                            f"Docs: {res.get('stdout')[:150]}..."
                        )
                        
                        EvidenceService.create_evidence(
                            db=db,
                            repository_id=repo.id,
                            source_type="WEBCMD",
                            source_reference=" ".join(args),
                            content=evidence_content,
                            reliability=0.95,
                            source="incident_agent",
                            confidence=0.95,
                            evidence_id=ev_id
                        )
                        
                        collected_ev.append({
                            "evidence_id": ev_id,
                            "source_type": "WEBCMD",
                            "content": evidence_content
                        })
                        
                        await WorkflowStreamService.publish_event(
                            workflow_id=wf_id,
                            event_type="EVIDENCE_ADDED",
                            status="RESEARCHING",
                            message=f"External documentation retrieved and parsed as evidence {ev_id}."
                        )
                
                # Update incident evidence list and repeat loop
                incident.evidence_collected = collected_ev
                db.commit()

            # Record final root cause
            incident.root_cause_state = root_cause.state
            incident.root_cause_summary = root_cause.explanation
            incident.resolution_summary = root_cause.explanation
            db.commit()
            
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="ROOT_CAUSE_FOUND",
                status="DEBUGGING",
                message=f"Root Cause Agent completed analysis. Classification: {root_cause.state}."
            )
            incident.workflow_status = "DEBUGGING"
            db.commit()

            # 6. Generate proposed fix plan
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="AGENT_STARTED",
                status="DEBUGGING",
                message="Fix Planning Agent designing non-destructive minimal safe patch."
            )
            
            fix = await FixPlanner.generate_fix_plan(repo, incident, root_cause.explanation)
            
            incident.fix_plan = fix.model_dump()
            incident.fix_plan_status = "AWAITING_APPROVAL"
            incident.workflow_status = "AWAITING_APPROVAL"
            db.commit()
            
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="FIX_AWAITING_APPROVAL",
                status="AWAITING_APPROVAL",
                message="Non-destructive fix plan drafted and preview generated. Awaiting developer approval."
            )
            
            return incident
            
        except Exception as e:
            logger.error(f"Failed to investigate incident {incident_id}: {e}", exc_info=True)
            incident.status = "failed"
            incident.workflow_status = "FAILED"
            incident.resolution_summary = f"Investigation crashed: {str(e)}"
            db.commit()
            
            await WorkflowStreamService.publish_event(
                workflow_id=wf_id,
                event_type="AGENT_FAILED",
                status="FAILED",
                message=f"Investigation failed with error: {str(e)}"
            )
            return incident
