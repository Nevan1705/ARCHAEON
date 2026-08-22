from sqlalchemy.orm import Session
from backend.app.models.db_models import EvidenceModel
import uuid

class EvidenceService:
    @staticmethod
    def create_evidence(
        db: Session,
        repository_id: int,
        source_type: str,  # LOCAL_CODE, CONFIGURATION, DEPENDENCY_ANALYSIS, MEMORY
        source_reference: str,  # e.g., "package.json", "main.py:L10"
        content: str,
        reliability: float,
        source: str,  # agent name
        confidence: float = 1.0,
        evidence_id: str = None
    ) -> EvidenceModel:
        """
        Record a piece of evidence.
        """
        if not evidence_id:
            evidence_id = f"ev_{uuid.uuid4().hex[:8]}"
        else:
            evidence_id = f"{evidence_id}_{uuid.uuid4().hex[:6]}"
            
        evidence = EvidenceModel(
            repository_id=repository_id,
            evidence_id=evidence_id,
            source_type=source_type,
            source_reference=source_reference,
            content=content,
            reliability=reliability,
            source=source,
            confidence=confidence
        )
        db.add(evidence)
        db.commit()
        db.refresh(evidence)
        return evidence

    @staticmethod
    def get_evidence_by_repo(db: Session, repository_id: int) -> list[EvidenceModel]:
        """
        Fetch all evidence items for a given repository.
        """
        return db.query(EvidenceModel).filter(EvidenceModel.repository_id == repository_id).all()
