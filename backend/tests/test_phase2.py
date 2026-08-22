import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
import os
import tempfile
import time

from backend.app.main import app
from backend.app.core.database import get_db, SessionLocal
from backend.app.models.db_models import RepositoryModel, ComponentModel, EvidenceModel

client = TestClient(app)

def test_phase2_endpoints_flow():
    # 1. Create a mock local repository
    with tempfile.TemporaryDirectory() as temp_repo_dir:
        # Create some files
        with open(os.path.join(temp_repo_dir, "app.py"), "w", encoding="utf-8") as f:
            f.write("import sys\nimport os\nprint('hello')\n")
            
        with open(os.path.join(temp_repo_dir, "package.json"), "w", encoding="utf-8") as f:
            f.write('{"name": "test-repo", "dependencies": {"next": "^14.0.0"}}\n')

        # 2. Ingest the mock repository
        ingest_res = client.post("/repositories", json={"path": temp_repo_dir})
        assert ingest_res.status_code == 201
        repo_id = ingest_res.json()["id"]

        # 3. Trigger analyze endpoint
        analyze_res = client.post(f"/repositories/{repo_id}/analyze")
        assert analyze_res.status_code == 200
        assert analyze_res.json()["status"] == "started"

        # Wait a moment for background pipeline task to run
        db = SessionLocal()
        try:
            # Poll status for up to 10 seconds
            success = False
            for _ in range(20):
                db.expire_all()
                repo = db.query(RepositoryModel).filter(RepositoryModel.id == repo_id).first()
                if repo.status == "completed":
                    success = True
                    break
                elif repo.status == "failed":
                    pytest.fail(f"Analysis failed: {repo.error_message}")
                time.sleep(0.5)
            
            assert success is True, "Background analysis did not finish in time"

            # 4. Verify architecture output
            arch_res = client.get(f"/repositories/{repo_id}/architecture")
            assert arch_res.status_code == 200
            arch_data = arch_res.json()
            assert "nodes" in arch_data
            assert "edges" in arch_data
            assert len(arch_data["nodes"]) > 0

            # 5. Verify knowledge output
            knowledge_res = client.get(f"/repositories/{repo_id}/knowledge")
            assert knowledge_res.status_code == 200
            k_data = knowledge_res.json()
            assert "components" in k_data
            assert "relationships" in k_data
            assert "dependencies" in k_data
            assert "confidence" in k_data

            # 6. Verify evidence output
            evidence_res = client.get(f"/repositories/{repo_id}/evidence")
            assert evidence_res.status_code == 200
            e_data = evidence_res.json()
            assert len(e_data) > 0
            assert "evidence_id" in e_data[0]
            assert "source_type" in e_data[0]
            assert "reliability" in e_data[0]

        finally:
            # Clean up db records for tests
            try:
                db.query(ComponentModel).filter(ComponentModel.repository_id == repo_id).delete()
                db.query(EvidenceModel).filter(EvidenceModel.repository_id == repo_id).delete()
                db.query(RepositoryModel).filter(RepositoryModel.id == repo_id).delete()
                db.commit()
            except Exception:
                pass
            db.close()
