from fastapi import APIRouter, Header, HTTPException
from app.config import settings
from app.schemas.contracts import (
    DoctorAssistRequest,
    DoctorAssistResponse,
    OrchestrateRequest,
    OrchestrateResponse,
    RagIngestRequest,
    RagQueryRequest,
    RagQueryResponse,
    ReportAnalyzeRequest,
    ReportAnalyzeResponse,
)
from app.agents.langgraph_agents import (
    build_doctor_assist_summary,
    run_multi_agent_workflow,
)
from app.document_processing.report_analyzer import analyze_report_document
from app.rag.qdrant_rag import rag_service

router = APIRouter(prefix="/api/v1")


def _verify_internal_secret(secret: str | None) -> None:
    if settings.internal_ai_secret and secret != settings.internal_ai_secret:
        raise HTTPException(status_code=401, detail="Invalid internal AI service secret")


@router.get("/health")
def health():
    return {
        "status": "ok",
        "service": "medimind-ai-service",
        "openaiConfigured": bool(settings.openai_api_key),
        "devMode": settings.ai_dev_mode,
    }


@router.post("/agents/orchestrate", response_model=OrchestrateResponse)
def orchestrate(
    req: OrchestrateRequest,
    x_internal_ai_secret: str | None = Header(default=None),
):
    _verify_internal_secret(x_internal_ai_secret)
    return run_multi_agent_workflow(req)


@router.post("/reports/analyze", response_model=ReportAnalyzeResponse)
def analyze_report(
    req: ReportAnalyzeRequest,
    x_internal_ai_secret: str | None = Header(default=None),
):
    _verify_internal_secret(x_internal_ai_secret)
    return analyze_report_document(
        file_base64=req.file_base64,
        mime_type=req.mime_type,
        category=req.category,
        language=req.language,
    )


@router.post("/rag/ingest")
def rag_ingest(
    req: RagIngestRequest,
    x_internal_ai_secret: str | None = Header(default=None),
):
    _verify_internal_secret(x_internal_ai_secret)
    return rag_service.ingest_document(req)


@router.post("/rag/query", response_model=RagQueryResponse)
def rag_query(
    req: RagQueryRequest,
    x_internal_ai_secret: str | None = Header(default=None),
):
    _verify_internal_secret(x_internal_ai_secret)
    return rag_service.query(req.query, language=req.language, top_k=req.top_k)


@router.post("/doctor-assist/summarize", response_model=DoctorAssistResponse)
def doctor_assist(
    req: DoctorAssistRequest,
    x_internal_ai_secret: str | None = Header(default=None),
):
    _verify_internal_secret(x_internal_ai_secret)
    return build_doctor_assist_summary(
        patient_summary=req.patient_summary,
        chief_complaint=req.chief_complaint,
        recent_reports=req.recent_reports,
    )

