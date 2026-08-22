import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
import time

from backend.app.main import app
from backend.app.core.database import SessionLocal
from backend.app.models.db_models import RepositoryModel, IncidentModel, ComponentModel

client = TestClient(app)

def test_phase3_endpoints_and_telemetry():
    # 1. Setup mock repository
    db = SessionLocal()
    
    # Cleanup any leftover test data from previous runs
    existing_repo = db.query(RepositoryModel).filter(RepositoryModel.path == "/mock/path/test-p3-repo").first()
    if existing_repo:
        db.query(ComponentModel).filter(ComponentModel.repository_id == existing_repo.id).delete()
        db.query(IncidentModel).filter(IncidentModel.repository_id == existing_repo.id).delete()
        db.query(RepositoryModel).filter(RepositoryModel.id == existing_repo.id).delete()
        db.commit()

    repo = RepositoryModel(
        name="test-p3-repo",
        path="/mock/path/test-p3-repo",
        status="ready",
        file_count=2,
        languages={"Python": 1},
        file_analysis_cache={"payment_service.py": {"imports": ["stripe"], "functions": ["verify_webhook"]}}
    )
    db.add(repo)
    db.commit()
    db.refresh(repo)
    repo_id = repo.id

    # Add a mock component to represent the backend so incident matches it
    comp = ComponentModel(
        repository_id=repo_id,
        name="Payment Controller",
        type="backend",
        responsibility="Manages subscription checkouts and listens for Stripe webhook event signals",
        source="architecture_mapper",
        confidence=0.95
    )
    db.add(comp)
    db.commit()

    try:
        # 2. Test Webcmd status endpoint
        status_res = client.get(f"/repositories/{repo_id}/webcmd/status")
        assert status_res.status_code == 200
        status_data = status_res.json()
        assert "installed" in status_data
        assert "version" in status_data
        assert "adapters" in status_data

        # 3. Submit an incident
        incident_res = client.post("/incidents", json={
            "repository_id": repo_id,
            "title": "Stripe webhook failure",
            "description": "The payments route fails with a signature verification exception when parsing webhooks.",
            "logs": "stripe.error.SignatureVerificationError: Invalid signature",
            "stack_trace": "line 124, in verify_event\nstripe.error.SignatureVerificationError: Invalid signature"
        })
        assert incident_res.status_code == 200
        incident_data = incident_res.json()
        assert incident_data["status"] == "open"
        incident_id = incident_data["id"]

        # 4. Trigger incident investigation
        investigate_res = client.post(f"/incidents/{incident_id}/investigate")
        assert investigate_res.status_code == 200
        assert investigate_res.json()["status"] == "started"

        # Wait a moment for background investigation worker to execute
        investigation_completed = False
        for _ in range(20):
            db.expire_all()
            inc = db.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
            if inc.workflow_status == "AWAITING_APPROVAL":
                investigation_completed = True
                break
            elif inc.status == "failed":
                pytest.fail(f"Incident investigation failed: {inc.resolution_summary}")
            time.sleep(0.5)

        assert investigation_completed is True, "Incident investigation did not reach AWAITING_APPROVAL state"

        # Approve the fix plan as required by Phase 4 lifecycle to proceed to resolution
        approve_res = client.post(f"/incidents/{incident_id}/approve-fix")
        assert approve_res.status_code == 200

        # Wait for test verification and final resolution (finished state)
        finished = False
        for _ in range(20):
            db.expire_all()
            inc = db.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
            if inc.workflow_status in ["COMPLETED", "FAILED"]:
                finished = True
                break
            time.sleep(0.5)

        assert finished is True, "Incident lifecycle did not complete"

        # Check resolved details
        db.expire_all()
        inc = db.query(IncidentModel).filter(IncidentModel.id == incident_id).first()
        assert "Payment Controller" in inc.affected_components
        assert len(inc.research_questions) > 0
        assert inc.resolution_summary is not None
        assert "stripe" in inc.resolution_summary.lower()

    finally:
        # Cleanup
        try:
            db.query(ComponentModel).filter(ComponentModel.repository_id == repo_id).delete()
            db.query(IncidentModel).filter(IncidentModel.repository_id == repo_id).delete()
            db.query(RepositoryModel).filter(RepositoryModel.id == repo_id).delete()
            db.commit()
        except Exception:
            pass
        db.close()
