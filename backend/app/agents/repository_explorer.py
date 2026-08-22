from pydantic import BaseModel, Field
from typing import List, Literal, Dict
import json
import logging
from backend.app.services.llm_service import llm_service
from backend.app.models.db_models import RepositoryModel

logger = logging.getLogger("archaeon.repository_explorer")

class ExplorerItem(BaseModel):
    name: str = Field(..., description="The name of the language, framework, entry point, directory, config, component, etc.")
    category: Literal["languages", "frameworks", "entry_points", "important_directories", "configuration_files", "test_locations", "important_components", "unknown_components"]
    type: Literal["VERIFIED_FACT", "INFERENCE", "ASSUMPTION", "UNKNOWN"]
    confidence: float = Field(..., description="Confidence score from 0.0 to 1.0")
    evidence: str = Field(..., description="Supporting evidence details from deterministic files, code logic or directory structures")

class RepositoryExplorerOutput(BaseModel):
    items: List[ExplorerItem]

class RepositoryExplorer:
    @staticmethod
    async def explore(repository: RepositoryModel) -> RepositoryExplorerOutput:
        """
        Analyze the repository structure, configs, and language statistics using Groq interpretation.
        """
        # Step 1: Collect deterministic findings
        languages = repository.languages or {}
        config_files = repository.configuration_files or []
        test_dirs = repository.test_directories or []
        
        # Parse tree for top level directories
        tree = repository.directory_tree or {}
        top_directories = []
        if "children" in tree and tree["children"]:
            for child in tree["children"]:
                if child.get("is_dir"):
                    top_directories.append(child.get("name"))

        # Find likely entry points from file analysis cache
        file_cache = repository.file_analysis_cache or {}
        potential_entry_points = []
        for filepath, analysis in file_cache.items():
            score = analysis.get("entry_point_score", 0)
            if score > 0:
                potential_entry_points.append({
                    "path": filepath,
                    "score": score,
                    "languages": "Python" if filepath.endswith(".py") else "JavaScript/TypeScript"
                })
        
        # Sort potential entry points by score
        potential_entry_points = sorted(potential_entry_points, key=lambda x: x["score"], reverse=True)[:5]

        # Step 2: Formulate prompt for LLM Interpretation
        system_prompt = (
            "You are an expert software archaeology AI. Your goal is to analyze deterministic repository metadata "
            "and produce a structured understanding of its technologies, entry points, configuration, and components.\n"
            "Return JSON matching the following schema. Output only raw JSON without any markdown markers, preamble, "
            "or conversational filler:\n\n"
            "{\n"
            "  \"items\": [\n"
            "    {\n"
            "      \"name\": \"string\",\n"
            "      \"category\": \"languages\" | \"frameworks\" | \"entry_points\" | \"important_directories\" | \"configuration_files\" | \"test_locations\" | \"important_components\" | \"unknown_components\",\n"
            "      \"type\": \"VERIFIED_FACT\" | \"INFERENCE\" | \"ASSUMPTION\" | \"UNKNOWN\",\n"
            "      \"confidence\": float (0.0 to 1.0),\n"
            "      \"evidence\": \"string\"\n"
            "    }\n"
            "  ]\n"
            "}"
        )

        user_prompt = (
            f"Please analyze this scanned repository metadata:\n\n"
            f"Repository Name: {repository.name}\n"
            f"Languages: {json.dumps(languages)}\n"
            f"Configuration Files Detected: {json.dumps(config_files)}\n"
            f"Test Directories Detected: {json.dumps(test_dirs)}\n"
            f"Top Level Directories: {json.dumps(top_directories)}\n"
            f"Likely entry points (by AST score): {json.dumps(potential_entry_points)}\n\n"
            "Instructions:\n"
            "1. Classify languages, configs, and test locations as VERIFIED_FACT (confidence 1.0).\n"
            "2. Infer frameworks (e.g. FastAPI, Next.js, React) based on configurations or files (type INFERENCE).\n"
            "3. Identify important directories (e.g., 'backend', 'frontend', 'app') and important components.\n"
            "4. Categorize items into the appropriate categories. Be rigorous."
        )

        try:
            raw_response = await llm_service.generate_response(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.1
            )
            
            # Clean up potential markdown formatting
            clean_json = raw_response.strip()
            if clean_json.startswith("```json"):
                clean_json = clean_json[7:]
            if clean_json.endswith("```"):
                clean_json = clean_json[:-3]
            clean_json = clean_json.strip()
            
            # If mock client returned, generate structured fallback
            if "[MOCK RESPONSE" in clean_json or not clean_json:
                return RepositoryExplorer._generate_mock_output(repository, languages, config_files, test_dirs, top_directories, potential_entry_points)
                
            return RepositoryExplorerOutput.model_validate_json(clean_json)
            
        except Exception as e:
            logger.error(f"Error executing RepositoryExplorer LLM analysis: {e}. Falling back to deterministic generation.")
            return RepositoryExplorer._generate_mock_output(repository, languages, config_files, test_dirs, top_directories, potential_entry_points)

    @staticmethod
    def _generate_mock_output(
        repository: RepositoryModel, 
        languages: Dict, 
        config_files: List, 
        test_dirs: List, 
        top_dirs: List, 
        potential_entry_points: List
    ) -> RepositoryExplorerOutput:
        """
        Deterministic fallback when Groq LLM is not configured or fails.
        """
        items = []
        
        # Languages (VERIFIED_FACT)
        for lang in languages:
            items.append(ExplorerItem(
                name=lang,
                category="languages",
                type="VERIFIED_FACT",
                confidence=1.0,
                evidence=f"File count scanner detected {languages[lang]} {lang} files."
            ))
            
        # Config Files (VERIFIED_FACT)
        for cfg in config_files:
            items.append(ExplorerItem(
                name=cfg,
                category="configuration_files",
                type="VERIFIED_FACT",
                confidence=1.0,
                evidence="Configuration file found in workspace root or subfolders."
            ))
            
        # Test Dirs (VERIFIED_FACT)
        for td in test_dirs:
            items.append(ExplorerItem(
                name=td,
                category="test_locations",
                type="VERIFIED_FACT",
                confidence=1.0,
                evidence="Test directory layout pattern matched by scanner."
            ))

        # Important Directories (INFERENCE)
        for d in top_dirs:
            items.append(ExplorerItem(
                name=d,
                category="important_directories",
                type="INFERENCE",
                confidence=0.9,
                evidence=f"Top level folder '{d}' likely hosts major code components."
            ))

        # Frameworks (INFERENCE)
        has_python = "Python" in languages
        has_js_ts = "JavaScript" in languages or "TypeScript" in languages
        
        if has_python:
            for cfg in config_files:
                if "requirements.txt" in cfg or "pyproject.toml" in cfg:
                    items.append(ExplorerItem(
                        name="Python Backend Stack",
                        category="frameworks",
                        type="INFERENCE",
                        confidence=0.95,
                        evidence=f"Identified Python config file '{cfg}'."
                    ))
        if has_js_ts:
            for cfg in config_files:
                if "package.json" in cfg:
                    items.append(ExplorerItem(
                        name="NodeJS App Framework",
                        category="frameworks",
                        type="INFERENCE",
                        confidence=0.95,
                        evidence=f"Identified NPM package descriptor '{cfg}'."
                    ))

        # Likely Entry Points (INFERENCE)
        for ep in potential_entry_points:
            items.append(ExplorerItem(
                name=ep["path"],
                category="entry_points",
                type="INFERENCE",
                confidence=0.8,
                evidence=f"Entry point AST analysis score of {ep['score']} (e.g. main/app naming or main-guard block)."
            ))

        return RepositoryExplorerOutput(items=items)
