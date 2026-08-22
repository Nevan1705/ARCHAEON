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

    @classmethod
    def execute_command(
        cls, 
        args: list[str], 
        db: Session = None, 
        repository_id: int = None,
        workflow_goal: str = None
    ) -> dict:
        """
        Safely execute a Webcmd command with argument array to prevent shell injection.
        """
        cmd_path = cls.get_webcmd_path()
        full_args = [cmd_path] + args
        
        logger.info(f"Executing Webcmd: {full_args}")
        
        try:
            res = subprocess.run(full_args, capture_output=True, text=True, timeout=60)
            
            stdout_str = res.stdout or ""
            stderr_str = res.stderr or ""
            exit_code = res.returncode
            
            # Attempt to parse json output if -f json was used
            parsed_json = None
            if "-f json" in " ".join(args) or "--format json" in " ".join(args) or "-f yaml" in " ".join(args):
                try:
                    # Clean markdown wrapper blocks if any
                    clean_str = stdout_str.strip()
                    if clean_str.startswith("```json"):
                        clean_str = clean_str[7:]
                    if clean_str.endswith("```"):
                        clean_str = clean_str[:-3]
                    clean_str = clean_str.strip()
                    parsed_json = json.loads(clean_str)
                except Exception:
                    pass
            
            # Record workflow in DB if successful and database is available
            if exit_code == 0 and db and repository_id and workflow_goal:
                surface = args[0] if len(args) > 0 else "unknown"
                workflow_id = f"wf_{datetime.utcnow().strftime('%Y%m%d%H%M%S')}_{surface}"
                
                try:
                    # Store workflow metadata
                    workflow = WebcmdWorkflowModel(
                        repository_id=repository_id,
                        workflow_id=workflow_id,
                        surface=surface,
                        goal=workflow_goal,
                        command=args,
                        input_schema={"args": args},
                        output_schema={"format": "json" if parsed_json else "raw"},
                        verification_status="verified",
                        last_used_at=datetime.utcnow(),
                        source="webcmd_service",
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
                "parsed_json": parsed_json
            }
        except Exception as e:
            logger.error(f"Failed to execute Webcmd command {args}: {e}")
            return {
                "stdout": "",
                "stderr": str(e),
                "exit_code": -1,
                "parsed_json": None
            }
