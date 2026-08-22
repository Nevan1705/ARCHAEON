import pytest
from fastapi.testclient import TestClient
import time
from sqlalchemy.orm import Session

from backend.app.main import app
from backend.app.core.database import SessionLocal
from backend.app.models.db_models import RepositoryModel, IncidentModel, ComponentModel

client = TestClient(app)

def test_phase4_debugging_lifecycle():
    # 1. Setup mock repository
    db = SessionLocal()
    
    # Cleanup any leftover test data from previous runs
    existing_repo = db.query(RepositoryModel).filter(RepositoryModel.path == "/mock/path/test-p4-repo").first()
    if existing_repo:
        db.query(ComponentModel).filter(ComponentModel.repository_id == existing_repo.id).delete()
        db.query(IncidentModel).filter(IncidentModel.repository_id == existing_repo.id).delete()
        db.query(RepositoryModel).filter(RepositoryModel.id == existing_repo.id).delete()
        db.commit()

    repo = RepositoryModel(
        name="test-p4-repo",
        path="/mock/path/test-p4-repo",
        status="ready",
        file_count=2,
        languages={"Python": 1},
        file_analysis_cache={"payment_service.py": {"imports": ["stripe"], "functions": ["verify_webhook"]}}
    )
    db.add(repo)
    db.commit()
    db.refresh(repo)
    repo_id = repo.id

    comp = ComponentModel(
        repository_id=repo_id,
        name="Payment Controller",
        type="backend",
        responsibility="Manages Stripe webhooks",
        source="architecture_mapper",
        confidence=0.95
    )
    db.add(comp)
    db.commit()

    try:
        # 2. Submit incident
        incident_res = client.post("/incidents", json={
            "repository_id": repo_id,
            "title": "Stripe webhook invalid signature",
            "description": "Webhook fails signature checks on request construct",
            "logs": "stripe.error.SignatureVerificationError",
            "stack_trace": "line 124, in verify_event"
        })
        assert incident_res.status_code == 200
        inc_data = incident_res.json()
        inc_id = inc_data["id"]

        # 3. Stream event subscription test
        stream_res = client.get(f"/workflows/{inc_id}/stream")
        assert stream_res.status_code == 200
        # It's an SSE endpoint so we don't block waiting for connection stream logs, but confirm headers are correct
        assert "text/event-stream" in stream_res.headers["content-type"]

        # 4. Trigger investigate
        investigate_res = client.post(f"/incidents/{inc_id}/investigate")
        assert investigate_res.status_code == 200

        # Wait for investigation background runner to execute agents
        completed_investigating = False
        for _ in range(20):
            db.expire_all()
            inc = db.query(IncidentModel).filter(IncidentModel.id == inc_id).first()
            if inc.workflow_status == "AWAITING_APPROVAL":
                completed_investigating = True
                break
            elif inc.status == "failed":
                pytest.fail(f"Investigation crashed: {inc.resolution_summary}")
            time.sleep(0.5)

        assert completed_investigating is True, "Debugging pipeline did not reach AWAITING_APPROVAL state"

        # Verify hypotheses, root cause state, and fix plan are saved
        db.expire_all()
        inc = db.query(IncidentModel).filter(IncidentModel.id == inc_id).first()
        assert len(inc.hypotheses) > 0
        assert inc.root_cause_state in ["VERIFIED", "HIGH_CONFIDENCE", "INSUFFICIENT_EVIDENCE"]
        assert inc.fix_plan is not None
        assert inc.fix_plan_status == "AWAITING_APPROVAL"
        assert "backend/app/main.py" in inc.fix_plan["affected_files"]

        # 5. Approve Fix Plan -> trigger test agent verification
        approve_res = client.post(f"/incidents/{inc_id}/approve-fix")
        assert approve_res.status_code == 200
        assert approve_res.json()["status"] == "approved"

        # Wait for test agent verification to finish running tests (which will fail/complete because mock paths are missing)
        completed_testing = False
        for _ in range(20):
            db.expire_all()
            inc = db.query(IncidentModel).filter(IncidentModel.id == inc_id).first()
            if inc.workflow_status in ["COMPLETED", "FAILED"]:
                completed_testing = True
                break
            time.sleep(0.5)

        assert completed_testing is True, "Test Agent run did not terminate"

        # Confirm test_results populated
        db.expire_all()
        inc = db.query(IncidentModel).filter(IncidentModel.id == inc_id).first()
        assert inc.test_results is not None
        assert inc.test_results["status"] in ["PASS", "FAIL", "NOT_RUN"]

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
