from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class Citation(BaseModel):
    title: str
    section: str = ""
    source: str = ""
    score: float = 0.0


class ChatHistoryItem(BaseModel):
    role: str
    content: str


class DoctorContextItem(BaseModel):
    id: str
    name: str
    specialization: str
    fee: float = 0.0


class OrchestrateRequest(BaseModel):
    user_id: str
    user_role: Literal["patient", "doctor", "admin", "ai_assistant"]
    conversation_id: str = ""
    message: str = Field(..., min_length=1, max_length=4000)
    language: Literal["en", "ta"] = "en"
    history: List[ChatHistoryItem] = []
    available_doctors: List[DoctorContextItem] = []
    report_context: Optional[Dict[str, Any]] = None
    admin_stats: Optional[Dict[str, Any]] = None


class OrchestrateResponse(BaseModel):
    agentName: str
    content: str
    citations: List[Citation] = []
    safetyFlags: List[str] = []
    emergencyDetected: bool = False
    pendingAction: Optional[Dict[str, Any]] = None
    mode: Literal["ai_service", "development_fallback"] = "ai_service"


class ReportAnalyzeRequest(BaseModel):
    file_name: str
    mime_type: str
    category: str = "General Laboratory Reports"
    language: Literal["en", "ta"] = "en"
    file_base64: str


class ParsedLabTest(BaseModel):
    testName: str
    result: str
    numericValue: Optional[float] = None
    unit: str = ""
    referenceRange: str = "Not supplied in report"
    referenceMin: Optional[float] = None
    referenceMax: Optional[float] = None
    status: Literal["normal", "attention", "urgent", "unknown"] = "unknown"
    explanation: str = ""
    explanationTa: str = ""


class ReportAnalyzeResponse(BaseModel):
    extractedText: str
    parsedTests: List[ParsedLabTest] = []
    aiSummary: str
    aiSummaryTa: str = ""
    isVerifiedMedicalAnalysis: bool = False


class RagIngestRequest(BaseModel):
    title: str
    source: str = "Trusted Medical Guideline"
    section: str = "General"
    category: str = "General Medicine"
    license: str = "CC-BY / Public Health"
    text: str = Field(..., min_length=20)


class RagQueryRequest(BaseModel):
    query: str = Field(..., min_length=2)
    language: Literal["en", "ta"] = "en"
    top_k: int = Field(default=4, ge=1, le=10)


class RagQueryResponse(BaseModel):
    answer: str
    citations: List[Citation] = []
    insufficientEvidence: bool = False


class DoctorAssistRequest(BaseModel):
    patient_summary: str
    chief_complaint: str = ""
    recent_reports: List[Dict[str, Any]] = []


class DoctorAssistResponse(BaseModel):
    draftNotes: str
    followUpSuggestion: str
    requiresDoctorApproval: bool = True

