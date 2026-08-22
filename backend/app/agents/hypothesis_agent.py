from pydantic import BaseModel, Field
from typing import List
import json
import logging
from backend.app.services.llm_service import llm_service
from backend.app.models.db_models import RepositoryModel, IncidentModel

logger = logging.getLogger("archaeon.hypothesis_agent")

class HypothesisOutput(BaseModel):
    hypothesis_id: str = Field(..., description="Unique identifier (e.g., H1, H2)")
    description: str = Field(..., description="Possibility explanation")
    supporting_evidence: List[str] = Field(default_factory=list, description="References supporting this")
    contradicting_evidence: List[str] = Field(default_factory=list, description="References contradicting this")
    confidence: float = Field(..., description="Confidence score between 0.0 and 1.0")
    verification_step: str = Field(..., description="Actionable command/check to verify this hypothesis")

class HypothesisAgent:
    @staticmethod
    async def generate_hypotheses(
        repository: RepositoryModel,
        incident: IncidentModel,
        evidence_list: List[dict]
    ) -> List[HypothesisOutput]:
        """
        Produce multiple hypotheses to explain the root cause.
        """
        system_prompt = (
            "You are a principal debugging agent. Analyze the repository configs, incident logs, "
            "and collected evidence to generate multiple potential hypotheses.\n"
            "Every hypothesis MUST reference concrete evidence items (IDs or filenames). "
            "Do not speculate without backing evidence.\n\n"
            "Return a JSON array of objects matching the schema. Output only raw JSON, no markdown wrappers, no preamble:\n\n"
            "[\n"
            "  {\n"
            "    \"hypothesis_id\": \"string\",\n"
            "    \"description\": \"string\",\n"
            "    \"supporting_evidence\": [\"string\"],\n"
            "    \"contradicting_evidence\": [\"string\"],\n"
            "    \"confidence\": float,\n"
            "    \"verification_step\": \"string\"\n"
            "  }\n"
            "]"
        )

        user_prompt = (
            f"Repository: {repository.name}\n"
            f"Incident: {incident.title}\n"
            f"Description: {incident.description}\n"
            f"Logs: {incident.logs or 'None'}\n"
            f"Stack Trace: {incident.stack_trace or 'None'}\n"
            f"Collected Evidence: {json.dumps(evidence_list)}\n"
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
                return HypothesisAgent._generate_mock_hypotheses(incident, evidence_list)
                
            parsed = json.loads(clean_json)
            return [HypothesisOutput.model_validate(item) for item in parsed]
            
        except Exception as e:
            logger.error(f"Error in HypothesisAgent: {e}. Using fallback.")
            return HypothesisAgent._generate_mock_hypotheses(incident, evidence_list)

    @staticmethod
    def _generate_mock_hypotheses(incident: IncidentModel, evidence_list: List[dict]) -> List[HypothesisOutput]:
        """
        Fallback generator for Hypothesis Agent.
        """
        content_bag = f"{incident.title} {incident.description} {incident.logs or ''} {incident.stack_trace or ''}".lower()
        
        # Pull any evidence IDs we can reference
        ev_ids = [e.get("evidence_id", "ev_local_code") for e in evidence_list]
        if not ev_ids:
            ev_ids = ["ev_incident_submission"]

        if "stripe" in content_bag or "signature" in content_bag:
            return [
                HypothesisOutput(
                    hypothesis_id="H1",
                    description="Webhook signature verification is failing because the stripe endpoint secret key is missing or invalid in environment configurations.",
                    supporting_evidence=[ev_ids[0]] if ev_ids else [],
                    contradicting_evidence=[],
                    confidence=0.9,
                    verification_step="Check payment_service.py/main.py configuration settings for STRIPE_WEBHOOK_SECRET."
                ),
                HypothesisOutput(
                    hypothesis_id="H2",
                    description="The received webhook payload request body encoding is modified before parsing signature causing checksum failure.",
                    supporting_evidence=[ev_ids[0]] if ev_ids else [],
                    contradicting_evidence=["Local mock tests bypass payload modification constraints"],
                    confidence=0.45,
                    verification_step="Print raw payload byte length in server middleware logs."
                )
            ]
        else:
            return [
                HypothesisOutput(
                    hypothesis_id="H1",
                    description="Application startup error due to missing environment key requirements.",
                    supporting_evidence=[ev_ids[0]],
                    contradicting_evidence=[],
                    confidence=0.85,
                    verification_step="Check settings.py or config loading for required variables."
                ),
                HypothesisOutput(
                    hypothesis_id="H2",
                    description="Database connection timeout or dialect driver missing.",
                    supporting_evidence=[ev_ids[-1]],
                    contradicting_evidence=[],
                    confidence=0.5,
                    verification_step="Check connection parameters, database ports, and drivers."
                )
            ]
