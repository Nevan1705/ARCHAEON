from pydantic import BaseModel, Field
from typing import List, Dict, Set
import os
import re
import logging
from backend.app.models.db_models import RepositoryModel

logger = logging.getLogger("archaeon.dependency_analyzer")

class DependencyItem(BaseModel):
    source_file: str = Field(..., description="File that contains the dependency")
    target: str = Field(..., description="Target file, module, package, external API, database, or service")
    type: str = Field(..., description="Type: import, package, service, db, api")
    evidence: str = Field(..., description="Import statement or matched code line demonstrating dependency")

class DependencyAnalyzerOutput(BaseModel):
    dependencies: List[DependencyItem]

class DependencyAnalyzer:
    @staticmethod
    def analyze(repository: RepositoryModel) -> DependencyAnalyzerOutput:
        """
        Analyze files cache and repository code deterministically to build a dependency list.
        """
        repo_path = repository.path
        file_cache = repository.file_analysis_cache or {}
        dependencies = []
        
        # Track all known internal files for resolution
        all_internal_files = set(file_cache.keys())
        
        # Helper: Try to resolve imports to internal files
        def resolve_internal_module(source_rel_path: str, import_str: str) -> str:
            # Python relative imports (e.g., '.core.config' or '..db')
            if import_str.startswith('.'):
                # Count dots
                dots_count = 0
                for char in import_str:
                    if char == '.':
                        dots_count += 1
                    else:
                        break
                clean_import = import_str[dots_count:]
                
                # Get base dir of source file
                parts = source_rel_path.split('/')
                dir_parts = parts[:-1]
                # Go up dots_count - 1 levels
                up_levels = dots_count - 1
                if up_levels > 0 and len(dir_parts) >= up_levels:
                    dir_parts = dir_parts[:-up_levels]
                
                base_dir = "/".join(dir_parts)
                import_path_parts = clean_import.split('.') if clean_import else []
                candidate_rel = f"{base_dir}/{'/'.join(import_path_parts)}" if base_dir else "/".join(import_path_parts)
                candidate_rel = candidate_rel.strip('/')
                
                # Check options
                for suffix in ['.py', '.ts', '.js', '/__init__.py', '.tsx', '.jsx']:
                    test_path = candidate_rel + suffix
                    if test_path in all_internal_files:
                        return test_path
            
            # Absolute imports from top level of repo (e.g., 'backend.app.core.config')
            # Try replacing dots with slashes
            import_slashes = import_str.replace('.', '/')
            for suffix in ['.py', '.ts', '.js', '/__init__.py', '.tsx', '.jsx']:
                test_path = import_slashes + suffix
                if test_path in all_internal_files:
                    return test_path
                    
            # Try JS relative imports (e.g., './utils', '../components/sidebar')
            if import_str.startswith('./') or import_str.startswith('../'):
                parts = source_rel_path.split('/')
                dir_parts = parts[:-1]
                
                # Resolve relative segment
                import_parts = import_str.split('/')
                for p in import_parts:
                    if p == '.':
                        continue
                    elif p == '..':
                        if dir_parts:
                            dir_parts.pop()
                    else:
                        dir_parts.append(p)
                        
                candidate_rel = "/".join(dir_parts)
                for suffix in ['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js', '/index.tsx']:
                    test_path = candidate_rel + suffix
                    if test_path in all_internal_files:
                        return test_path
                        
            return ""

        # Analyze imports
        for filepath, analysis in file_cache.items():
            imports = analysis.get("imports", [])
            for imp in imports:
                resolved_internal = resolve_internal_module(filepath, imp)
                if resolved_internal:
                    dependencies.append(DependencyItem(
                        source_file=filepath,
                        target=resolved_internal,
                        type="import",
                        evidence=f"Imports module '{imp}'"
                    ))
                else:
                    # Third-party package
                    package_name = imp.split('.')[0] if '.' in imp else imp
                    dependencies.append(DependencyItem(
                        source_file=filepath,
                        target=package_name,
                        type="package",
                        evidence=f"Imports third-party dependency '{imp}'"
                    ))

            # Step 2: Scan file content directly using regex for databases, services, and APIs
            abs_filepath = os.path.join(repo_path, filepath)
            if os.path.exists(abs_filepath) and os.path.isfile(abs_filepath):
                try:
                    with open(abs_filepath, "r", encoding="utf-8", errors="ignore") as f:
                        content = f.read()
                        
                    lines = content.splitlines()
                    
                    # Regex rules
                    # API calls:
                    api_pattern = re.compile(r'(requests\.(get|post|put|delete)|httpx\.(AsyncClient|Client)|fetch\(|axios\.(get|post|put|delete))')
                    # DB references:
                    db_pattern = re.compile(r'(create_engine|SessionLocal|db\.query|\.execute\(|SELECT\s+.*\s+FROM|INSERT\s+INTO|UPDATE\s+.*\s+SET|DELETE\s+FROM|sqlite:///|postgresql://|mongodb://)')
                    # Services:
                    service_pattern = re.compile(r'(boto3|google\.cloud|firebase|groq|AsyncGroq|sendgrid|stripe)')
                    
                    for idx, line in enumerate(lines):
                        # Avoid matching comments/docstrings where possible (simple prefix check)
                        trimmed = line.strip()
                        if trimmed.startswith('#') or trimmed.startswith('//') or trimmed.startswith('*'):
                            continue
                            
                        # API calls check
                        api_match = api_pattern.search(line)
                        if api_match:
                            dependencies.append(DependencyItem(
                                source_file=filepath,
                                target=api_match.group(0),
                                type="api",
                                evidence=f"L{idx+1}: {trimmed}"
                            ))
                            
                        # DB check
                        db_match = db_pattern.search(line)
                        if db_match:
                            dependencies.append(DependencyItem(
                                source_file=filepath,
                                target=db_match.group(0),
                                type="db",
                                evidence=f"L{idx+1}: {trimmed}"
                            ))
                            
                        # Services check
                        service_match = service_pattern.search(line)
                        if service_match:
                            dependencies.append(DependencyItem(
                                source_file=filepath,
                                target=service_match.group(0),
                                type="service",
                                evidence=f"L{idx+1}: {trimmed}"
                            ))
                except Exception as e:
                    logger.warning(f"Error reading file {filepath} for regex dependency scan: {e}")

        # Remove exact duplicates
        unique_dependencies = []
        seen = set()
        for d in dependencies:
            key = (d.source_file, d.target, d.type, d.evidence)
            if key not in seen:
                seen.add(key)
                unique_dependencies.append(d)

        return DependencyAnalyzerOutput(dependencies=unique_dependencies)
