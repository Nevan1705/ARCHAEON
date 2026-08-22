import subprocess
import os
import shutil
import json
import logging
from datetime import datetime
from sqlalchemy.orm import Session
from backend.app.models.db_models import WebcmdWorkflowModel

logger = logging.getLogger("archaeon.webcmd_service")

class WebcmdService:
    @staticmethod
    def get_webcmd_path() -> str:
        """
        Dynamically locate the npm webcmd.cmd executable on Windows, or return fallback.
        """
        # On Windows, globals are placed in %APPDATA%\npm
        appdata = os.environ.get("APPDATA", "")
        if appdata:
            npm_cmd = os.path.join(appdata, "npm", "webcmd.cmd")
            if os.path.exists(npm_cmd):
                return npm_cmd
                
        # Try system path search
        which_path = shutil.which("webcmd")
        if which_path:
            return which_path
            
        return "webcmd"  # Fallback to path invocation

    @classmethod
    def check_installation(cls) -> bool:
        """
        Check if webcmd CLI is installed and responsive.
        """
        try:
            cmd_path = cls.get_webcmd_path()
            res = subprocess.run([cmd_path, "--version"], capture_output=True, text=True, check=True)
            return len(res.stdout.strip()) > 0
        except Exception as e:
            logger.warning(f"Webcmd installation check failed: {e}")
            return False

    @classmethod
    def detect_version(cls) -> str:
        """
        Detect webcmd version.
        """
        try:
            cmd_path = cls.get_webcmd_path()
            res = subprocess.run([cmd_path, "--version"], capture_output=True, text=True, check=True)
            return res.stdout.strip()
        except Exception:
            return "unknown"

    @classmethod
    def inspect_available_commands(cls) -> dict:
        """
        Inspect available site adapters, external CLIs, and built-in commands.
        """
        # Default fallback structure
        fallback = {
            "site_adapters": ["hackernews", "web"],
            "external_clis": ["discord", "docker", "gh", "lark-cli", "ntn", "obsidian", "tg", "vercel", "wrangler"],
            "commands": {
                "web": ["fetch"],
                "hackernews": ["ask", "best", "jobs", "new", "read", "search", "show", "top", "user"]
            }
        }
        if not cls.check_installation():
            return fallback

        try:
            cmd_path = cls.get_webcmd_path()
            res = subprocess.run([cmd_path, "list"], capture_output=True, text=True, check=True)
            # Simple line parsing of 'webcmd list' output
            stdout = res.stdout
            adapters = []
            externals = []
            
            # Simple heuristic parsing
            in_adapters = False
            in_externals = False
            
            for line in stdout.splitlines():
                line_strip = line.strip()
                if "Site adapters" in line:
                    in_adapters = True
                    in_externals = False
                    continue
                elif "external CLIs" in line:
                    in_externals = True
                    in_adapters = False
                    continue
                elif not line_strip:
                    continue
                
                # Check headers
                if line.startswith("  ") and not line.startswith("    "):
                    name = line_strip.split()[0]
                    if in_adapters:
                        adapters.append(name)
                    elif in_externals:
                        # e.g. discord(discord-cli)
                        clean_name = name.split('(')[0]
                        externals.append(clean_name)
            
            return {
                "site_adapters": adapters if adapters else fallback["site_adapters"],
                "external_clis": externals if externals else fallback["external_clis"],
                "commands": fallback["commands"]
            }
        except Exception as e:
            logger.warning(f"Error parsing webcmd list: {e}")
            return fallback

    # In-memory ring buffer for recent executions across all agents and the shell
    _execution_history: list[dict] = []

    @classmethod
    def get_execution_history(cls, repository_id: int = None) -> list[dict]:
        """
        Get recent command execution logs across the project.
        """
        if repository_id is not None:
            return [e for e in cls._execution_history if e.get("repository_id") == repository_id or e.get("repository_id") is None]
        return list(cls._execution_history)

    @classmethod
    def execute_command(
        cls, 
        args: list[str], 
        db: Session = None, 
        repository_id: int = None,
        workflow_goal: str = None,
        caller: str = "Interactive Shell"
    ) -> dict:
        """
        Safely execute a Webcmd command with argument array to prevent shell injection.
        Logs execution to in-memory history and database workflows.
        """
        cmd_path = cls.get_webcmd_path()
        full_args = [cmd_path] + args
        start_time = datetime.utcnow()
        
        exec_id = f"cmd_{start_time.strftime('%H%M%S%f')[:10]}"
        log_entry = {
            "id": exec_id,
            "repository_id": repository_id,
            "command": args,
            "goal": workflow_goal or f"Run webcmd {' '.join(args[:3])}",
            "caller": caller,
            "status": "RUNNING",
            "started_at": start_time.isoformat(),
            "finished_at": None,
            "exit_code": None,
            "duration_ms": 0,
            "stdout_preview": "",
            "stderr_preview": ""
        }
        cls._execution_history.insert(0, log_entry)
        if len(cls._execution_history) > 100:
            cls._execution_history.pop()

        logger.info(f"Executing Webcmd ({caller}): {full_args}")
        
        try:
            res = subprocess.run(full_args, capture_output=True, text=True, timeout=60)
            end_time = datetime.utcnow()
            
            stdout_str = res.stdout or ""
            stderr_str = res.stderr or ""
            exit_code = res.returncode
            duration = int((end_time - start_time).total_seconds() * 1000)
            
            # Attempt to parse json output if -f json was used
            parsed_json = None
            if "-f json" in " ".join(args) or "--format json" in " ".join(args) or "-f yaml" in " ".join(args):
                try:
                    clean_str = stdout_str.strip()
                    if clean_str.startswith("```json"):
                        clean_str = clean_str[7:]
                    if clean_str.endswith("```"):
                        clean_str = clean_str[:-3]
                    clean_str = clean_str.strip()
                    parsed_json = json.loads(clean_str)
                except Exception:
                    pass
            
            # Update in-memory log
            log_entry["status"] = "SUCCESS" if exit_code == 0 else "FAILED"
            log_entry["finished_at"] = end_time.isoformat()
            log_entry["exit_code"] = exit_code
            log_entry["duration_ms"] = duration
            log_entry["stdout_preview"] = stdout_str[:250]
            log_entry["stderr_preview"] = stderr_str[:250]

            # Record workflow in DB if successful and database is available
            if exit_code == 0 and db and repository_id and workflow_goal:
                surface = args[0] if len(args) > 0 else "unknown"
                workflow_id = f"wf_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}_{surface}"
                
                try:
                    workflow = WebcmdWorkflowModel(
                        repository_id=repository_id,
                        workflow_id=workflow_id,
                        surface=surface,
                        goal=workflow_goal,
                        command=args,
                        input_schema={"args": args, "caller": caller},
                        output_schema={"format": "json" if parsed_json else "raw"},
                        verification_status="verified",
                        last_used_at=datetime.utcnow(),
                        source=caller or "webcmd_service",
                        confidence=1.0
                    )
                    db.add(workflow)
                    db.commit()
                except Exception as db_err:
                    logger.warning(f"Failed to persist workflow metadata: {db_err}")
            
            return {
                "stdout": stdout_str,
                "stderr": stderr_str,
                "exit_code": exit_code,
                "parsed_json": parsed_json,
                "duration_ms": duration,
                "caller": caller
            }
        except Exception as e:
            end_time = datetime.utcnow()
            duration = int((end_time - start_time).total_seconds() * 1000)
            log_entry["status"] = "FAILED"
            log_entry["finished_at"] = end_time.isoformat()
            log_entry["exit_code"] = -1
            log_entry["duration_ms"] = duration
            log_entry["stderr_preview"] = str(e)
            
            logger.error(f"Failed to execute Webcmd command {args}: {e}")
            return {
                "stdout": "",
                "stderr": str(e),
                "exit_code": -1,
                "parsed_json": None,
                "duration_ms": duration,
                "caller": caller
            }

