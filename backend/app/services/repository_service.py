import os
import ast
import re
import shutil
from pathlib import Path
from sqlalchemy.orm import Session
from backend.app.models.repository import RepositoryModel
from backend.app.schemas.repository import FileAnalysisDetails, RepositoryTreeNode

# Mapping extension to language name
EXTENSION_TO_LANGUAGE = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".html": "HTML",
    ".css": "CSS",
    ".md": "Markdown",
    ".json": "JSON",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".sh": "Shell",
    ".bat": "Batch",
    ".ps1": "PowerShell",
    ".dockerfile": "Dockerfile",
    "dockerfile": "Dockerfile",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".c": "C",
    ".cpp": "C++",
    ".h": "C/C++ Header"
}

# Directories to ignore during traversal
IGNORE_DIRS = {
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    ".git",
    "dist",
    "build",
    ".next",
    ".pytest_cache",
    "out",
    "target",
    ".agents"
}

# Configuration files to explicitly look for
CONFIG_FILES = {
    "package.json",
    "requirements.txt",
    "pyproject.toml",
    "Dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    ".env.example",
    "tsconfig.json",
    "next.config.js",
    "next.config.mjs",
    "tailwind.config.js",
    "tailwind.config.ts",
    "webpack.config.js"
}

# Test directories/locations to explicitly search for
TEST_DIR_NAMES = {
    "test",
    "tests",
    "__tests__",
    "spec",
    "specs"
}

def is_safe_path(base_dir: str, target_path: str) -> bool:
    """
    Ensure the target path is inside the base_dir to avoid directory traversal out of bounds.
    """
    try:
        base_abs = os.path.normcase(os.path.realpath(base_dir))
        target_abs = os.path.normcase(os.path.realpath(target_path))
        return os.path.normcase(os.path.commonpath([base_abs, target_abs])) == base_abs
    except Exception:
        return False

def analyze_python_file(file_path: str) -> FileAnalysisDetails:
    """
    Analyze python file using AST parsing to extract imports, classes, functions, and entry point score.
    """
    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        lines = content.splitlines()
        loc = len(lines)
        
        tree = ast.parse(content)
        imports = []
        functions = []
        classes = []
        entry_score = 0
        
        filename = os.path.basename(file_path)
        if filename in ["main.py", "app.py", "run.py"]:
            entry_score += 5
            
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for name in node.names:
                    imports.append(name.name)
            elif isinstance(node, ast.ImportFrom):
                module = node.module or ""
                for name in node.names:
                    imports.append(f"{module}.{name.name}" if module else name.name)
            elif isinstance(node, ast.ClassDef):
                classes.append(node.name)
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                functions.append(node.name)
            elif isinstance(node, ast.If):
                # Check for if __name__ == '__main__':
                try:
                    if (isinstance(node.test, ast.Compare) and 
                        isinstance(node.test.left, ast.Name) and 
                        node.test.left.id == "__name__" and
                        len(node.test.comparators) == 1 and
                        isinstance(node.test.comparators[0], ast.Constant) and
                        node.test.comparators[0].value == "__main__"):
                        entry_score += 10
                except Exception:
                    pass
                    
        return FileAnalysisDetails(
            imports=sorted(list(set(imports))),
            functions=sorted(list(set(functions))),
            classes=sorted(list(set(classes))),
            exports=[],
            lines_of_code=loc,
            entry_point_score=entry_score
        )
    except Exception:
        # Fallback to simple line counting if AST parsing fails
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                loc = len(f.readlines())
            return FileAnalysisDetails(lines_of_code=loc)
        except Exception:
            return FileAnalysisDetails(lines_of_code=0)

def analyze_js_ts_file(file_path: str) -> FileAnalysisDetails:
    """
    Analyze JS/TS/JSX/TSX files using regex to extract imports, exports, functions, and classes.
    """
    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        lines = content.splitlines()
        loc = len(lines)
        
        # Regexes for imports
        import_patterns = [
            r'(?:import|export)\s+.*?\s+from\s+[\'"]([^\'"]+)[\'"]',
            r'import\s+[\'"]([^\'"]+)[\'"]',
            r'require\(\s*[\'"]([^\'"]+)[\'"]\s*\)'
        ]
        imports = []
        for pattern in import_patterns:
            matches = re.findall(pattern, content)
            imports.extend(matches)
            
        # Regexes for exports
        export_patterns = [
            r'export\s+(?:const|let|var|function|class|type|interface|default)\s+([a-zA-Z0-9_$]+)',
            r'module\.exports\s*='
        ]
        exports = []
        for pattern in export_patterns:
            matches = re.findall(pattern, content)
            exports.extend(matches)
            
        # Regexes for functions
        function_patterns = [
            r'function\s+([a-zA-Z0-9_$]+)\s*\(',
            r'(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:async\s*)?\(.*?\)\s*=>'
        ]
        functions = []
        for pattern in function_patterns:
            matches = re.findall(pattern, content)
            functions.extend(matches)
            
        # Regexes for classes
        class_patterns = [
            r'class\s+([a-zA-Z0-9_$]+)'
        ]
        classes = []
        for pattern in class_patterns:
            matches = re.findall(pattern, content)
            classes.extend(matches)
            
        entry_score = 0
        filename = os.path.basename(file_path)
        if filename in ["index.js", "index.ts", "main.js", "main.ts", "app.js", "app.ts", "server.js", "server.ts"]:
            entry_score += 5
            
        return FileAnalysisDetails(
            imports=sorted(list(set(imports))),
            functions=sorted(list(set(functions))),
            classes=sorted(list(set(classes))),
            exports=sorted(list(set(exports))),
            lines_of_code=loc,
            entry_point_score=entry_score
        )
    except Exception:
        return FileAnalysisDetails(lines_of_code=0)

class RepositoryService:
    @staticmethod
    def get_repository(db: Session, repo_id: int) -> RepositoryModel:
        return db.query(RepositoryModel).filter(RepositoryModel.id == repo_id).first()

    @staticmethod
    def get_repositories(db: Session) -> list[RepositoryModel]:
        return db.query(RepositoryModel).all()

    @classmethod
    def ingest_repository(cls, db: Session, path: str) -> RepositoryModel:
        # Check if already exists in DB
        normalized_path = os.path.realpath(path)
        existing = db.query(RepositoryModel).filter(RepositoryModel.path == normalized_path).first()
        
        if existing:
            # We will trigger a rescan in place
            repo = existing
            repo.status = "scanning"
            repo.error_message = None
            db.commit()
        else:
            repo_name = os.path.basename(normalized_path) or "root"
            repo = RepositoryModel(
                name=repo_name,
                path=normalized_path,
                status="scanning"
            )
            db.add(repo)
            db.commit()
            db.refresh(repo)
            
        try:
            # Perform scanning synchronously for now
            cls._scan_and_analyze(db, repo)
        except Exception as e:
            repo.status = "failed"
            repo.error_message = str(e)
            db.commit()
            
        return repo

    @classmethod
    def _scan_and_analyze(cls, db: Session, repo: RepositoryModel):
        root_path = repo.path
        
        if not os.path.exists(root_path):
            raise ValueError(f"Path does not exist: {root_path}")
        if not os.path.isdir(root_path):
            raise ValueError(f"Path is not a directory: {root_path}")
            
        file_count = 0
        languages = {}
        configuration_files = []
        test_directories = []
        file_analysis_cache = {}
        
        # Build Tree and analyze
        def build_node(current_path: str) -> RepositoryTreeNode:
            nonlocal file_count
            
            # Check traversal safety
            if not is_safe_path(root_path, current_path):
                import logging
                logging.getLogger("archaeon").error(f"Traversal safety check failed: root_path={repr(root_path)}, current_path={repr(current_path)}")
                raise PermissionError("Access denied: Traversal outside repository root is blocked.")
                
            name = os.path.basename(current_path) or "root"
            is_dir = os.path.isdir(current_path)
            
            if is_dir:
                children = []
                try:
                    items = sorted(os.listdir(current_path))
                except Exception:
                    # Handle permission errors or read errors gracefully
                    items = []
                    
                # Check if this is a test directory
                if name.lower() in TEST_DIR_NAMES:
                    rel_test_dir = os.path.relpath(current_path, root_path).replace("\\", "/")
                    test_directories.append(rel_test_dir)
                    
                for item in items:
                    if item in IGNORE_DIRS:
                        continue
                    item_path = os.path.join(current_path, item)
                    children.append(build_node(item_path))
                    
                return RepositoryTreeNode(
                    name=name,
                    path=os.path.relpath(current_path, root_path).replace("\\", "/"),
                    is_dir=True,
                    size=0,
                    children=children
                )
            else:
                # File handling
                file_count += 1
                rel_path = os.path.relpath(current_path, root_path).replace("\\", "/")
                
                # Config files detection
                if name in CONFIG_FILES:
                    configuration_files.append(rel_path)
                    
                # Language detection
                ext = os.path.splitext(name)[1].lower()
                # Special check for Dockerfile which has no extension
                lang = EXTENSION_TO_LANGUAGE.get(ext)
                if not lang and name.lower() == "dockerfile":
                    lang = "Dockerfile"
                if not lang:
                    lang = "Other"
                languages[lang] = languages.get(lang, 0) + 1
                
                size = 0
                try:
                    size = os.path.getsize(current_path)
                except Exception:
                    pass
                    
                # Analyze file contents if Python or JS/TS
                if ext == ".py":
                    analysis = analyze_python_file(current_path)
                    file_analysis_cache[rel_path] = analysis.model_dump()
                elif ext in [".js", ".jsx", ".ts", ".tsx"]:
                    analysis = analyze_js_ts_file(current_path)
                    file_analysis_cache[rel_path] = analysis.model_dump()
                    
                return RepositoryTreeNode(
                    name=name,
                    path=rel_path,
                    is_dir=False,
                    size=size,
                    children=None
                )
                
        tree = build_node(root_path)
        
        # Save results to DB
        repo.file_count = file_count
        repo.languages = languages
        repo.configuration_files = sorted(configuration_files)
        repo.test_directories = sorted(test_directories)
        repo.directory_tree = tree.model_dump()
        repo.file_analysis_cache = file_analysis_cache
        repo.status = "ready"
        
        db.commit()
        db.refresh(repo)
