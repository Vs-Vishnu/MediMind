from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    ai_host: str = "0.0.0.0"
    ai_port: int = 8000
    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    qdrant_url: str = "http://127.0.0.1:6333"
    qdrant_api_key: str = ""
    qdrant_collection: str = "medimind_medical_knowledge"
    internal_ai_secret: str = ""
    ai_dev_mode: bool = True

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

