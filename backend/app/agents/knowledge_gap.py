from pydantic import BaseModel, Field
from typing import List
import json
import logging
from backend.app.services.llm_service import llm_service
from backend.app.models.db_models import RepositoryModel

logger = logging.getLogger("archaeon.knowledge_gap")

class KnowledgeGapOutput(BaseModel):
    question: str = Field(..., description="The main research question to resolve the gap")
    local_evidence: List[str] = Field(default_factory=list, description="List of local files or references where the gap was observed")
    missing_information: List[str] = Field(default_factory=list, description="Specific details or configurations missing locally")
    confidence: float = Field(..., description="Confidence score between 0.0 and 1.0")
    research_required: bool = Field(default=True, description="Whether external research is necessary")

class KnowledgeGapDetector:
    @staticmethod
    async def detect_gaps(
        repository: RepositoryModel,
        incident_description: str = None,
        incident_logs: str = None
    ) -> List[KnowledgeGapOutput]:
        """
        Scan repository structure or incident telemetry to detect knowledge gaps that need external research.
        """
        # Step 1: Detect basic local items
        config_files = repository.configuration_files or []
        languages = repository.languages or {}
        
        system_prompt = (
            "You are a specialized software verification agent. Your goal is to identify knowledge gaps "
            "where local code config is insufficient to explain runtime behavior or API connections.\n"
            "Analyze the codebase configuration and optional incident logs to identify what information is missing.\n"
            "Return a JSON array of objects matching the schema. Output only raw JSON, no markdown markers, no preamble:\n\n"
            "[\n"
            "  {\n"
            "    \"question\": \"string\",\n"
            "    \"local_evidence\": [\"string\"],\n"
            "    \"missing_information\": [\"string\"],\n"
            "    \"confidence\": float,\n"
            "    \"research_required\": boolean\n"
            "  }\n"
            "]"
        )

        user_prompt = (
            f"Repository: {repository.name}\n"
            f"Languages: {json.dumps(languages)}\n"
            f"Configs: {json.dumps(config_files)}\n"
            f"Incident NL: {incident_description or 'None'}\n"
            f"Incident Logs: {incident_logs or 'None'}\n\n"
            "Instructions:\n"
            "1. Focus on undocumented external APIs, unclear auth schemes, missing env keys, or unexplained stack traces.\n"
            "2. Ensure each gap question is clear and targeted."
        )

        try:
            raw_response = await llm_service.generate_response(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.1
            )
            
            clean_json = raw_response.strip()
            if clean_json.startswith("```json"):
                clean_json = clean_json[7:]
            if clean_json.endswith("```"):
                clean_json = clean_json[:-3]
            clean_json = clean_json.strip()
            
            if "[MOCK RESPONSE" in clean_json or not clean_json:
                return KnowledgeGapDetector._generate_mock_gaps(repository, incident_description, incident_logs)
                
            # Parse list of objects
            parsed = json.loads(clean_json)
            return [KnowledgeGapOutput.model_validate(item) for item in parsed]
            
        except Exception as e:
            logger.error(f"Error in KnowledgeGapDetector: {e}. Using fallback.")
            return KnowledgeGapDetector._generate_mock_gaps(repository, incident_description, incident_logs)

    @staticmethod
    def _generate_mock_gaps(
        repository: RepositoryModel,
        incident_description: str = None,
        incident_logs: str = None
    ) -> List[KnowledgeGapOutput]:
        """
        Fallback implementation for Knowledge Gap Detector.
        """
        gaps = []
        
        # If there's an incident
        if incident_description or incident_logs:
            desc = (incident_description or "").lower() + " " + (incident_logs or "").lower()
            if "stripe" in desc:
                gaps.append(KnowledgeGapOutput(
                    question="How does Stripe verify webhook request signatures in FastAPI?",
                    local_evidence=["stripe.error.SignatureVerificationError in logs", "webhook route in backend/app/main.py"],
                    missing_information=["Webhook signature verification headers", "Stripe key loading config details"],
                    confidence=0.95,
                    research_required=True
                ))
            elif "database" in desc or "postgres" in desc or "sqlite" in desc:
                gaps.append(KnowledgeGapOutput(
                    question="Why does the DB connection fail during concurrent queries?",
                    local_evidence=["sqlite3.OperationalError: no such column", "database.py connection pool"],
                    missing_information=["SQLite concurrency parameters", "Database schema migration states"],
                    confidence=0.9,
                    research_required=True
                ))
            else:
                gaps.append(KnowledgeGapOutput(
                    question=f"What is causing the runtime failure: '{incident_description or 'unspecified error'}'?",
                    local_evidence=["Error logs submitted to incident center"],
                    missing_information=["Exact function trigger context", "Related environmental variables"],
                    confidence=0.85,
                    research_required=True
                ))
        else:
            # General analysis gaps
            has_groq = any("llm_service" in f for f in repository.file_analysis_cache.keys())
            if has_groq:
                gaps.append(KnowledgeGapOutput(
                    question="How does the Groq AsyncGroq client handle API rate limits and token headers?",
                    local_evidence=["backend/app/services/llm_service.py"],
                    missing_information=["Groq cloud rate limiting metadata", "Error retry headers definition"],
                    confidence=0.8,
                    research_required=True
                ))
            
            # General web framework gap
            if "package.json" in repository.configuration_files:
                gaps.append(KnowledgeGapOutput(
                    question="Which Next.js rendering strategy is configured for the dashboard pages?",
                    local_evidence=["frontend/package.json", "frontend/app/page.tsx"],
                    missing_information=["Next.js SSR/ISR cache details", "Page bundle configurations"],
                    confidence=0.75,
                    research_required=True
                ))
                
        return gaps
