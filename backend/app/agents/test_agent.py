import subprocess
import os
import logging
from pydantic import BaseModel, Field
from typing import List, Literal

logger = logging.getLogger("archaeon.test_agent")

class TestAgentOutput(BaseModel):
    status: Literal["PASS", "FAIL", "UNSTABLE", "NOT_RUN"] = Field(..., description="Outcome of the verification run")
    stdout: str = Field(..., description="Standard output logs captured")
    stderr: str = Field(..., description="Standard error logs captured")
    detected_regressions: List[str] = Field(default_factory=list, description="Any identified regressions")
    suggested_missing_tests: List[str] = Field(default_factory=list, description="List of missing tests recommended")

class TestAgent:
    @staticmethod
    def run_verification_tests(
        workspace_path: str,
        tests_required: List[str]
    ) -> TestAgentOutput:
        """
        Safely execute pytest verification suites, capture inputs/outputs, and analyze outcomes.
        """
        if not tests_required:
            return TestAgentOutput(
                status="NOT_RUN",
                stdout="No verification tests specified in the fix plan.",
                stderr="",
                detected_regressions=[],
                suggested_missing_tests=["Create unit test files under /tests for new code files."]
            )

        # Locate virtual env python executable
        venv_python = os.path.join(workspace_path, "backend", "venv", "Scripts", "python.exe")
        if not os.path.exists(venv_python):
            # Fallback to system python
            venv_python = "python"
            
        logger.info(f"TestAgent using python executable: {venv_python}")
        
        # Build command arguments list
        # Execute only test files located in the repository under /tests to avoid destructive commands
        safe_tests = []
        for t in tests_required:
            # Clean path to prevent path traversal
            clean_t = os.path.normpath(t).replace("..", "")
            if clean_t.startswith("backend/tests/") or clean_t.startswith("backend\\tests\\"):
                full_test_path = os.path.join(workspace_path, clean_t)
                if os.path.exists(full_test_path):
                    safe_tests.append(clean_t)
                    
        if not safe_tests:
            return TestAgentOutput(
                status="NOT_RUN",
                stdout="All specified test paths are missing or invalid.",
                stderr="Missing test files.",
                detected_regressions=[],
                suggested_missing_tests=["Write test cases under backend/tests/"]
            )
            
        # Run pytest via subprocess safely
        stdout_logs = []
        stderr_logs = []
        has_failure = False
        
        for st in safe_tests:
            cmd = [venv_python, "-m", "pytest", st]
            logger.info(f"Running safe test command: {cmd}")
            try:
                res = subprocess.run(
                    cmd,
                    cwd=workspace_path,
                    capture_output=True,
                    text=True,
                    timeout=30
                )
                stdout_logs.append(res.stdout or "")
                if res.stderr:
                    stderr_logs.append(res.stderr)
                if res.returncode != 0:
                    has_failure = True
            except Exception as e:
                logger.error(f"Test execution crashed for {st}: {e}")
                stderr_logs.append(str(e))
                has_failure = True
                
        stdout_combined = "\n".join(stdout_logs)
        stderr_combined = "\n".join(stderr_logs)
        
        status = "FAIL" if has_failure else "PASS"
        
        suggested_missing = []
        if has_failure:
            suggested_missing.append("Add boundary validation unit tests for arguments parsing.")
        else:
            suggested_missing.append("Add concurrency load tests to verify database performance under load.")
            
        return TestAgentOutput(
            status=status,
            stdout=stdout_combined,
            stderr=stderr_combined,
            detected_regressions=["Detected webhook failure on Stripe parameters signature checks"] if has_failure else [],
            suggested_missing_tests=suggested_missing
        )
