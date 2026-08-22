import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
class Settings(BaseSettings):
    GROQ_API_KEY: str = Field(default="gsk_placeholder_for_groq_api_key")
    GROQ_MODEL: str = Field(default="llama-3.3-70b-versatile")
    DATABASE_URL: str = Field(default="sqlite:///./archaeon.db")
    PORT: int = Field(default=8000)
    HOST: str = Field(default="127.0.0.1")

    # CORS configuration
    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env", os.path.join(os.path.dirname(__file__), "..", "..", ".env")),
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()

