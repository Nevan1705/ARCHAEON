from pydantic import BaseModel, Field
from typing import Literal, List
import json
import logging
from backend.app.services.llm_service import llm_service
from backend.app.models.db_models import RepositoryModel

logger = logging.getLogger("archaeon.research_planner")

class ResearchPlannerOutput(BaseModel):
    research_question: str = Field(..., description="The research question to resolve")
    source_type: Literal["LOCAL_CODE", "MEMORY", "WEBCMD", "EXTERNAL_RESEARCH"] = Field(..., description="Target source layer")
    existing_command_found: bool = Field(..., description="True if an existing Webcmd command can answer this")
    exploration_required: bool = Field(..., description="True if external browser exploration is required")
    reason: str = Field(..., description="Concise explanation of the decision following Core Decision Flow")

class ResearchPlanner:
    @staticmethod
    async def plan_research(
        repository: RepositoryModel,
        question: str,
        available_commands: dict,
        local_evidence_summary: str = "",
        memory_summary: str = ""
    ) -> ResearchPlannerOutput:
        """
        Determine how to answer the question following the Core Decision Flow:
        LOCAL_CODE -> PERSISTENT MEMORY -> EXISTING WEBCMD COMMAND -> EXTERNAL EXPLORATION
        """
        system_prompt = (
            "You are an AI research planner. Your task is to select the most deterministic source "
            "to answer a software research question.\n"
            "Follow this Core Decision Flow strictly:\n"
            "1. LOCAL_CODE: Can the question be answered from files/configs already scanned?\n"
            "2. MEMORY: Can it be answered from persistent database summaries or knowledge items?\n"
            "3. WEBCMD: Can we reuse an existing Webcmd command (e.g. `webcmd web fetch --url <url>` or `webcmd hackernews search`) to fetch the doc/info?\n"
            "4. EXTERNAL_RESEARCH: If none of the above, mark exploration required.\n\n"
            "Return JSON matching the schema below. Output only raw JSON, no markdown markers, no preamble:\n\n"
            "{\n"
            "  \"research_question\": \"string\",\n"
            "  \"source_type\": \"LOCAL_CODE\" | \"MEMORY\" | \"WEBCMD\" | \"EXTERNAL_RESEARCH\",\n"
            "  \"existing_command_found\": boolean,\n"
            "  \"exploration_required\": boolean,\n"
            "  \"reason\": \"string\"\n"
            "}"
        )

        user_prompt = (
            f"Research Question: {question}\n"
            f"Local Evidence Summary: {local_evidence_summary or 'None'}\n"
            f"Database Memory Summary: {memory_summary or 'None'}\n"
            f"Available Webcmd Commands: {json.dumps(available_commands)}\n\n"
            "Instructions:\n"
            "1. Explain the decision path in the 'reason' field concisely.\n"
            "2. Default to WEBCMD (e.g. fetching a URL) if the documentation url is known or discoverable, instead of full browser crawling."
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
                return ResearchPlanner._generate_mock_plan(question, local_evidence_summary, memory_summary)
                
            return ResearchPlannerOutput.model_validate_json(clean_json)
            
        except Exception as e:
            logger.error(f"Error in ResearchPlanner: {e}. Using fallback.")
            return ResearchPlanner._generate_mock_plan(question, local_evidence_summary, memory_summary)

    @staticmethod
    def _generate_mock_plan(
        question: str,
        local_evidence_summary: str = "",
        memory_summary: str = ""
    ) -> ResearchPlannerOutput:
        """
        Fallback implementation for Research Planner.
        """
        q = question.lower()
        
        # Core Decision Flow checks:
        
        # 1. Local Code check
        if "local" in q or ("config" in q and "db_models" in q):
            return ResearchPlannerOutput(
                research_question=question,
                source_type="LOCAL_CODE",
                existing_command_found=False,
                exploration_required=False,
                reason="The question concerns local code structure which is present in scanned repository details."
            )
            
        # 2. Database Memory check
        if "cached" in q or "previous" in q:
            return ResearchPlannerOutput(
                research_question=question,
                source_type="MEMORY",
                existing_command_found=False,
                exploration_required=False,
                reason="The information can be answered directly from the persistent knowledge cache in database memory."
            )
            
        # 3. Webcmd check
        if "stripe" in q or "webhook" in q or "hacker" in q or "fetch" in q:
            target_url = "https://stripe.com/docs/webhooks/signatures" if "stripe" in q else "https://news.ycombinator.com"
            return ResearchPlannerOutput(
                research_question=question,
                source_type="WEBCMD",
                existing_command_found=True,
                exploration_required=False,
                reason=f"Stripe/HN documentation is external, but we can resolve it by executing the existing 'web fetch' command on {target_url}."
            )
            
        # 4. Fallback to external exploration
        return ResearchPlannerOutput(
            research_question=question,
            source_type="EXTERNAL_RESEARCH",
            existing_command_found=False,
            exploration_required=True,
            reason="The question is about general unknown parameters not documented in local code, persistent memory, or available Webcmd adapters."
        )
