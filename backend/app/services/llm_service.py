import logging
from groq import AsyncGroq
from backend.app.core.config import settings

logger = logging.getLogger("archaeon.llm_service")

class LLMService:
    def __init__(self):
        self.api_key = settings.GROQ_API_KEY
        self.model = settings.GROQ_MODEL
        
        # Check if key is configured (excluding placeholder)
        if self.api_key and "placeholder" not in self.api_key and self.api_key != "":
            try:
                self.client = AsyncGroq(api_key=self.api_key)
                logger.info("AsyncGroq client initialized successfully.")
            except Exception as e:
                logger.error(f"Error initializing AsyncGroq: {e}")
                self.client = None
        else:
            logger.warning("GROQ_API_KEY is not set or contains default placeholder. Groq client disabled.")
            self.client = None

    async def generate_response(
        self, 
        system_prompt: str, 
        user_prompt: str, 
        temperature: float = 0.2,
        max_tokens: int = 2048
    ) -> str:
        """
        Query Groq with a system prompt and a user prompt.
        """
        if not self.client:
            logger.warning("Groq API key is missing. Returning fallback mock response.")
            return f"[MOCK RESPONSE - GROQ NOT CONFIGURED]\nSystem: {system_prompt[:50]}...\nUser: {user_prompt[:50]}..."
            
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=temperature,
                max_tokens=max_tokens
            )
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"Error calling Groq API: {e}")
            raise e

# Global singleton
llm_service = LLMService()
