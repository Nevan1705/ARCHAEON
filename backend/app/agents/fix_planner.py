from pydantic import BaseModel, Field
from typing import List
import json
import logging
from backend.app.services.llm_service import llm_service
from backend.app.models.db_models import RepositoryModel, IncidentModel

logger = logging.getLogger("archaeon.fix_planner")

class FixPlannerOutput(BaseModel):
    affected_files: List[str] = Field(..., description="Files targeted for modification")
    proposed_changes: List[str] = Field(..., description="Summary of replacement lines or edits")
    reason: str = Field(..., description="Why this represents the minimum safe fix")
    expected_behavior: str = Field(..., description="Behavior of the system after applying the fix")
    regression_risks: List[str] = Field(default_factory=list, description="Potential side effects or breakages")
    tests_required: List[str] = Field(default_factory=list, description="Test suite paths or files to run")

class FixPlanner:
    @staticmethod
    async def generate_fix_plan(
        repository: RepositoryModel,
        incident: IncidentModel,
        root_cause_explanation: str
    ) -> FixPlannerOutput:
        """
        Produce a non-destructive minimum safe proposed fix.
        """
        system_prompt = (
            "You are a cautious senior systems architect. Generate a minimal safe fix plan to resolve the root cause.\n"
            "Do not modify files or make changes automatically.\n\n"
            "Return JSON matching the schema below. Output only raw JSON, no markdown markers, no preamble:\n\n"
            "{\n"
            "  \"affected_files\": [\"string\"],\n"
            "  \"proposed_changes\": [\"string\"],\n"
            "  \"reason\": \"string\",\n"
            "  \"expected_behavior\": \"string\",\n"
            "  \"regression_risks\": [\"string\"],\n"
            "  \"tests_required\": [\"string\"]\n"
            "}"
        )

        user_prompt = (
            f"Incident: {incident.title}\n"
            f"Description: {incident.description}\n"
            f"Root Cause explanation: {root_cause_explanation}\n"
            f"Repository files: {list(repository.file_analysis_cache.keys()) if repository.file_analysis_cache else []}\n"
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
                return FixPlanner._generate_mock_fix(incident)
                
            return FixPlannerOutput.model_validate_json(clean_json)
            
        except Exception as e:
            logger.error(f"Error in FixPlanner: {e}. Using fallback.")
            return FixPlanner._generate_mock_fix(incident)

    @staticmethod
    def _generate_mock_fix(incident: IncidentModel) -> FixPlannerOutput:
        """
        Fallback generator for Fix Planner.
        """
        content_bag = f"{incident.title} {incident.description} {incident.logs or ''}".lower()
        
        if "stripe" in content_bag or "signature" in content_bag:
            return FixPlannerOutput(
                affected_files=["backend/app/main.py", "backend/.env"],
                proposed_changes=[
                    "Add STRIPE_WEBHOOK_SECRET=whsec_testkey to backend/.env configurations.",
                    "Update webhook route in app/main.py: retrieve signature from headers['stripe-signature'], and verify using stripe.Webhook.construct_event(payload, sig, secret)."
                ],
                reason="Adding the endpoint secret and validation block satisfies Stripe security requirements without changing database models or payment workflows.",
                expected_behavior="The webhook endpoint will construct events successfully and return status HTTP 200.",
                regression_risks=["Potential ConnectionError if secret key format is invalid", "Webhook signature verification header missing in non-stripe client calls"],
                tests_required=["backend/tests/test_payment.py", "backend/tests/test_stripe_webhooks.py"]
            )
        else:
            return FixPlannerOutput(
                affected_files=["backend/app/core/config.py"],
                proposed_changes=[
                    "Define default fallback values for missing environment parameters."
                ],
                reason="Adding defaults prevents system startup exceptions due to missing environment keys.",
                expected_behavior="Application boots up cleanly using fallback parameters.",
                regression_risks=["Fallback credentials might pose security alerts if deployed directly to staging"],
                tests_required=["backend/tests/test_repository.py"]
            )
ui = """
"""
