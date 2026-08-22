from sqlalchemy.orm import Session
from sqlalchemy import text
from backend.app.models.db_models import (
    ComponentModel, RelationshipModel, DependencyModel, KnowledgeItemModel, EvidenceModel, RepositoryModel
)
import hashlib
from datetime import datetime

def generate_deterministic_embedding(content_str: str, dim: int = 384) -> list[float]:
    """
    Generates a deterministic L2-normalized float vector of length dim.
    Serves as a mock embedding for pgvector columns.
    """
    if not content_str:
        content_str = "empty"
    vals = []
    for i in range(dim):
        h = hashlib.sha256(f"{content_str}_{i}".encode('utf-8')).hexdigest()
        val = int(h[:8], 16) / 4294967295.0
        vals.append(val)
    # L2 normalize
    norm = sum(v*v for v in vals) ** 0.5
    return [v / norm for v in vals] if norm > 0 else vals

class MemoryService:
    @staticmethod
    def clear_previous_analysis(db: Session, repository_id: int):
        """
        Delete old analysis records associated with the repository before running a new scan.
        """
        db.query(ComponentModel).filter(ComponentModel.repository_id == repository_id).delete()
        db.query(RelationshipModel).filter(RelationshipModel.repository_id == repository_id).delete()
        db.query(DependencyModel).filter(DependencyModel.repository_id == repository_id).delete()
        db.query(KnowledgeItemModel).filter(KnowledgeItemModel.repository_id == repository_id).delete()
        db.query(EvidenceModel).filter(EvidenceModel.repository_id == repository_id).delete()
        db.commit()

    @staticmethod
    def store_component(
        db: Session,
        repository_id: int,
        name: str,
        type: str,
        responsibility: str,
        verified_facts: list[str],
        inferences: list[str],
        assumptions: list[str],
        unknowns: list[str],
        source: str,
        confidence: float
    ) -> ComponentModel:
        """
        Persist a software component to database.
        """
        # Generate embedding for component responsibility/name
        emb_text = f"{name} {type} {responsibility or ''}"
        embedding = generate_deterministic_embedding(emb_text)

        component = ComponentModel(
            repository_id=repository_id,
            name=name,
            type=type,
            responsibility=responsibility,
            verified_facts=verified_facts,
            inferences=inferences,
            assumptions=assumptions,
            unknowns=unknowns,
            source=source,
            confidence=confidence,
            embedding=embedding
        )
        db.add(component)
        db.commit()
        db.refresh(component)
        return component

    @staticmethod
    def store_relationship(
        db: Session,
        repository_id: int,
        source_component_name: str,
        target_component_name: str,
        type: str,
        source: str,
        confidence: float,
        evidence_ids: list[str]
    ) -> RelationshipModel:
        """
        Persist a component relationship.
        """
        relationship = RelationshipModel(
            repository_id=repository_id,
            source_component_name=source_component_name,
            target_component_name=target_component_name,
            type=type,
            source=source,
            confidence=confidence,
            evidence_ids=evidence_ids
        )
        db.add(relationship)
        db.commit()
        db.refresh(relationship)
        return relationship

    @staticmethod
    def store_dependency(
        db: Session,
        repository_id: int,
        source_file: str,
        target_file: str,
        type: str,
        source: str,
        confidence: float
    ) -> DependencyModel:
        """
        Persist a code dependency.
        """
        dependency = DependencyModel(
            repository_id=repository_id,
            source_file=source_file,
            target_file=target_file,
            type=type,
            source=source,
            confidence=confidence
        )
        db.add(dependency)
        db.commit()
        db.refresh(dependency)
        return dependency

    @staticmethod
    def store_knowledge_item(
        db: Session,
        repository_id: int,
        key: str,
        value: any,
        type: str,
        source: str,
        confidence: float
    ) -> KnowledgeItemModel:
        """
        Persist a general knowledge item.
        """
        item = KnowledgeItemModel(
            repository_id=repository_id,
            key=key,
            value=value,
            type=type,
            source=source,
            confidence=confidence
        )
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    @staticmethod
    def get_architecture(db: Session, repository_id: int) -> dict:
        """
        Retrieve architecture representation nodes and edges formatted for React Flow.
        """
        components = db.query(ComponentModel).filter(ComponentModel.repository_id == repository_id).all()
        relationships = db.query(RelationshipModel).filter(RelationshipModel.repository_id == repository_id).all()
        evidence_list = db.query(EvidenceModel).filter(EvidenceModel.repository_id == repository_id).all()
        dependencies_list = db.query(DependencyModel).filter(DependencyModel.repository_id == repository_id).all()

        evidence_map = {e.evidence_id: e for e in evidence_list}

        # Build nodes
        nodes = []
        for c in components:
            # Gather dependencies, callers, callees, and evidence for this node
            deps = []
            callers = []
            callees = []
            
            # Use relationship records for callers and callees
            for r in relationships:
                if r.source_component_name.lower() == c.name.lower():
                    callees.append(r.target_component_name)
                if r.target_component_name.lower() == c.name.lower():
                    callers.append(r.source_component_name)

            # Use file dependency records for packages
            for d in dependencies_list:
                # If this component is matched (file paths contain component name or matching files)
                if c.name.lower() in d.source_file.lower():
                    deps.append(d.target_file)

            # Find matching evidence items linked to this component or its name
            node_evidence = []
            for e in evidence_list:
                if c.name.lower() in e.content.lower() or c.name.lower() in e.source_reference.lower():
                    node_evidence.append({
                        "evidence_id": e.evidence_id,
                        "source_type": e.source_type,
                        "source_reference": e.source_reference,
                        "content": e.content,
                        "reliability": e.reliability
                    })

            nodes.append({
                "id": str(c.id),
                "name": c.name,
                "type": c.type,
                "responsibility": c.responsibility or "No responsibility description available.",
                "confidence": c.confidence,
                "verified_facts": c.verified_facts or [],
                "inferences": c.inferences or [],
                "assumptions": c.assumptions or [],
                "unknowns": c.unknowns or [],
                "dependencies": sorted(list(set(deps))),
                "callers": sorted(list(set(callers))),
                "callees": sorted(list(set(callees))),
                "evidence": node_evidence
            })

        # Build edges
        edges = []
        for r in relationships:
            # Find matching components for source and target IDs
            src_node = next((n for n in nodes if n["name"].lower() == r.source_component_name.lower()), None)
            tgt_node = next((n for n in nodes if n["name"].lower() == r.target_component_name.lower()), None)

            source_id = src_node["id"] if src_node else r.source_component_name
            target_id = tgt_node["id"] if tgt_node else r.target_component_name

            # Resolve evidence objects
            supporting_evidence = []
            for ev_id in (r.evidence_ids or []):
                ev = evidence_map.get(ev_id)
                if ev:
                    supporting_evidence.append({
                        "evidence_id": ev.evidence_id,
                        "source_type": ev.source_type,
                        "source_reference": ev.source_reference,
                        "content": ev.content,
                        "reliability": ev.reliability
                    })

            edges.append({
                "id": f"edge-{r.id}",
                "source": source_id,
                "target": target_id,
                "source_name": r.source_component_name,
                "target_name": r.target_component_name,
                "type": r.type,
                "confidence": r.confidence,
                "evidence": supporting_evidence
            })

        return {
            "nodes": nodes,
            "edges": edges
        }

    @staticmethod
    def get_knowledge(db: Session, repository_id: int) -> dict:
        """
        Retrieve global knowledge payload.
        """
        components = db.query(ComponentModel).filter(ComponentModel.repository_id == repository_id).all()
        relationships = db.query(RelationshipModel).filter(RelationshipModel.repository_id == repository_id).all()
        dependencies = db.query(DependencyModel).filter(DependencyModel.repository_id == repository_id).all()
        evidence = db.query(EvidenceModel).filter(EvidenceModel.repository_id == repository_id).all()
        knowledge_items = db.query(KnowledgeItemModel).filter(KnowledgeItemModel.repository_id == repository_id).all()

        # Calculate average confidence
        conf_sum = sum(c.confidence for c in components) + sum(r.confidence for r in relationships) + sum(d.confidence for d in dependencies)
        count = len(components) + len(relationships) + len(dependencies)
        avg_confidence = conf_sum / count if count > 0 else 1.0

        return {
            "components": [{
                "name": c.name,
                "type": c.type,
                "responsibility": c.responsibility,
                "verified_facts": c.verified_facts,
                "inferences": c.inferences,
                "confidence": c.confidence
            } for c in components],
            "relationships": [{
                "source_component_name": r.source_component_name,
                "target_component_name": r.target_component_name,
                "type": r.type,
                "confidence": r.confidence
            } for r in relationships],
            "dependencies": [{
                "source_file": d.source_file,
                "target_file": d.target_file,
                "type": d.type,
                "confidence": d.confidence
            } for d in dependencies],
            "evidence": [{
                "evidence_id": e.evidence_id,
                "source_type": e.source_type,
                "source_reference": e.source_reference,
                "content": e.content,
                "reliability": e.reliability
            } for e in evidence],
            "knowledge_items": [{
                "key": k.key,
                "value": k.value,
                "type": k.type
            } for k in knowledge_items],
            "confidence": avg_confidence
        }
