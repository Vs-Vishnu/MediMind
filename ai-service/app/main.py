from fastapi import FastAPI
from app.api.routes import router

app = FastAPI(
    title="MediMind AI Service",
    version="1.0.0",
    description="Multi-Agent LangGraph, Qdrant RAG, and Medical Document Intelligence Service",
)

app.include_router(router)

