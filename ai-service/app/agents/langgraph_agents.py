import re
from typing import Any, Dict, List, Optional, TypedDict
from langgraph.graph import END, StateGraph
from openai import OpenAI

from app.config import settings
from app.rag.qdrant_rag import rag_service
from app.schemas.contracts import (
    Citation,
    DoctorAssistResponse,
    OrchestrateRequest,
    OrchestrateResponse,
)

EMERGENCY_PATTERNS = [
    re.compile(r"chest pain", re.I),
    re.compile(r"difficulty breathing|shortness of breath", re.I),
    re.compile(r"unconscious|seizure|stroke|slurred speech", re.I),
    re.compile(r"severe bleeding|heart attack|suicidal", re.I),
    re.compile(r"மார்பு வலி|மூச்சு திணறல்"),
]


class AgentState(TypedDict):
    request: OrchestrateRequest
    route: str
    emergency_detected: bool
    agent_name: str
    content: str
    citations: List[Citation]
    safety_flags: List[str]
    pending_action: Optional[Dict[str, Any]]
    mode: str


def detect_emergency(text: str) -> bool:
    return any(p.search(text) for p in EMERGENCY_PATTERNS)


def supervisor_router(state: AgentState) -> AgentState:
    req = state["request"]
    msg = req.message.lower()

    if detect_emergency(req.message):
        return {**state, "route": "emergency", "emergency_detected": True}

    if any(
        w in msg
        for w in [
            "accident",
            "ambulance",
            "emergency",
            "first aid",
            "nearest hospital",
            "sos",
            "108",
            "112",
            "விபத்து",
            "ஆம்புலன்ஸ்",
            "அவசர",
        ]
    ):
        return {**state, "route": "emergency_response", "emergency_detected": True}

    if req.user_role == "doctor" and any(
        w in msg for w in ["summary", "note", "draft", "patient", "follow-up"]
    ):
        return {**state, "route": "doctor_assistant"}

    if req.user_role == "admin" and any(
        w in msg for w in ["analytics", "revenue", "trend", "report", "operations"]
    ):
        return {**state, "route": "healthcare_admin"}

    if req.report_context is not None or any(
        w in msg for w in ["report", "lab", "cbc", "hba1c", "hemoglobin", "cholesterol", "அறிக்கை"]
    ):
        return {**state, "route": "medical_report"}

    if any(
        w in msg for w in ["book", "appointment", "slot", "reschedule", "cancel", "doctor", "முன்பதிவு", "மருத்துவர்"]
    ):
        return {**state, "route": "appointment"}

    if any(
        w in msg
        for w in ["fever", "headache", "blood pressure", "symptom", "what is", "explain", "காய்ச்சல்", "தலைவலி", "இரத்த அழுத்தம்"]
    ):
        return {**state, "route": "rag"}

    return {**state, "route": "patient_assistant"}


def emergency_node(state: AgentState) -> AgentState:
    lang = state["request"].language
    content = (
        "அவசர எச்சரிக்கை: நீங்கள் குறிப்பிட்ட அறிகுறிகள் அவசர மருத்துவ கவனிப்பு தேவைப்படுவதாக இருக்கலாம். "
        "தயவுசெய்து தாமதிக்காமல் உடனடியாக 108 / 112 அவசர எண்ணை அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனையின் அவசர சிகிச்சைப் பிரிவிற்குச் செல்லவும்."
        if lang == "ta"
        else "URGENT EMERGENCY NOTICE: The symptoms you described may indicate a medical emergency. "
        "Please do not wait for further questions—call local emergency services (108 / 112 / 911) or "
        "go to the nearest Emergency Department immediately."
    )
    return {
        **state,
        "agent_name": "patient_assistant",
        "content": content,
        "citations": [
            Citation(
                title="Emergency Red-Flag Triage Protocol",
                section="Immediate Escalation",
                source="MediMind Safety Guardrail",
                score=1.0,
            )
        ],
        "safety_flags": ["EMERGENCY_ESCALATION"],
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def _call_llm_or_fallback(system_prompt: str, user_prompt: str, fallback_text: str) -> tuple[str, str]:
    if settings.openai_api_key:
        try:
            client = OpenAI(api_key=settings.openai_api_key)
            resp = client.chat.completions.create(
                model=settings.openai_chat_model,
                temperature=0.2,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            )
            return resp.choices[0].message.content or fallback_text, "ai_service"
        except Exception:
            pass
    return fallback_text, "development_fallback"


def patient_assistant_node(state: AgentState) -> AgentState:
    req = state["request"]
    fallback = (
        "வணக்கம்! நான் MediMind AI சுகாதார உதவியாளர். பொதுவான சுகாதாரத் தகவல்கள், மருத்துவச் சொற்கள் மற்றும் மருத்துவர் சந்திப்புகளில் உதவ முடியும். "
        "நான் மருத்துவ நோயறிதல் செய்யவோ மருந்து பரிந்துரைக்கவோ மாட்டேன்; மருத்துவ முடிவுகளுக்கு தகுதிவாய்ந்த மருத்துவரை அணுகவும்."
        if req.language == "ta"
        else "Hello! I am the MediMind AI Healthcare Assistant. I can provide general health information, "
        "explain medical terms, review uploaded lab reports, and assist with doctor appointments. "
        "I cannot diagnose conditions or prescribe medications—please consult a qualified doctor for medical advice."
    )
    system = (
        "You are MediMind AI Patient Assistant. Communicate clearly in the user's requested language "
        f"({req.language}). Never diagnose, never prescribe or change medications, communicate uncertainty, "
        "and advise seeing a qualified physician."
    )
    content, mode = _call_llm_or_fallback(system, req.message, fallback)
    return {
        **state,
        "agent_name": "patient_assistant",
        "content": content,
        "citations": [],
        "safety_flags": ["NON_DIAGNOSTIC_INFO"],
        "mode": mode,
    }


def medical_report_node(state: AgentState) -> AgentState:
    req = state["request"]
    ctx = req.report_context or {}
    tests = ctx.get("parsedTests", [])
    if tests:
        abnormal = [t for t in tests if t.get("status") == "attention"]
        summary_lines = [
            f"- {t.get('testName')}: {t.get('result')} {t.get('unit', '')} (Ref: {t.get('referenceRange', 'Not supplied')}) [{t.get('status')}]"
            for t in tests[:6]
        ]
        fallback = (
            f"Report Summary ({ctx.get('title', 'Uploaded Report')}):\n"
            + "\n".join(summary_lines)
            + f"\n\nParameters outside supplied reference ranges: {len(abnormal)}. "
            "Abnormal results require clinical interpretation by a qualified doctor."
        )
    else:
        rag_res = rag_service.query(req.message, language=req.language)
        fallback = rag_res.answer

    return {
        **state,
        "agent_name": "medical_report_agent",
        "content": fallback,
        "citations": [],
        "safety_flags": ["REPORT_EDUCATION_ONLY", "DOCTOR_INTERPRETATION_REQUIRED"],
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def rag_knowledge_node(state: AgentState) -> AgentState:
    req = state["request"]
    rag_res = rag_service.query(req.message, language=req.language)
    flags = ["GROUNDED_RAG"]
    if rag_res.insufficientEvidence:
        flags.append("INSUFFICIENT_EVIDENCE_GUARD")
    return {
        **state,
        "agent_name": "medical_knowledge_rag",
        "content": rag_res.answer,
        "citations": rag_res.citations,
        "safety_flags": flags,
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def appointment_node(state: AgentState) -> AgentState:
    req = state["request"]
    docs = [
        {"doctorId": d.id, "name": d.name, "specialization": d.specialization, "fee": d.fee}
        for d in req.available_doctors[:3]
    ]
    msg = (
        "சந்திப்பை முன்பதிவு செய்ய அல்லது மாற்ற, கீழே உள்ள மருத்துவர்களில் ஒருவரைத் தேர்ந்தெடுத்து உங்கள் வெளிப்படையான உறுதிப்படுத்தலை வழங்கவும்."
        if req.language == "ta"
        else "I found verified doctors with open clinic schedules. Before booking, rescheduling, or cancelling "
        "any appointment, explicit patient confirmation is required. Please select a doctor and slot to confirm."
    )
    return {
        **state,
        "agent_name": "appointment_agent",
        "content": msg,
        "citations": [],
        "safety_flags": ["HUMAN_CONFIRMATION_REQUIRED"],
        "pending_action": (
            {"type": "suggest_doctors", "requiresConfirmation": True, "doctors": docs}
            if docs
            else None
        ),
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def doctor_assistant_node(state: AgentState) -> AgentState:
    req = state["request"]
    fallback = (
        "[AI CLINICAL DRAFT — PHYSICIAN APPROVAL REQUIRED]\n"
        f"Query: {req.message}\n"
        "Structured SOAP outline prepared for clinician review. Final clinical decisions and "
        "prescriptions remain exclusively under qualified physician authority."
    )
    content, mode = _call_llm_or_fallback(
        "You are a clinical documentation assistant for physicians. Output a concise draft requiring physician approval.",
        req.message,
        fallback,
    )
    return {
        **state,
        "agent_name": "doctor_assistant",
        "content": content,
        "citations": [],
        "safety_flags": ["DRAFT_REQUIRES_DOCTOR_APPROVAL"],
        "mode": mode,
    }


def healthcare_admin_node(state: AgentState) -> AgentState:
    req = state["request"]
    stats = req.admin_stats or {}
    fallback = (
        "Administrative Operational Insights (Non-Clinical): "
        f"Tracked metrics context: {stats if stats else 'Use the Admin Analytics dashboard for live MongoDB aggregations.'}"
    )
    return {
        **state,
        "agent_name": "healthcare_admin",
        "content": fallback,
        "citations": [],
        "safety_flags": ["NON_CLINICAL_ADMIN_ONLY"],
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def emergency_response_node(state: AgentState) -> AgentState:
    req = state["request"]
    if req.language == "ta":
        content = (
            "அவசர உதவி வழிகாட்டி:\n"
            "1. உடனடியாக 112 (தேசிய அவசர எண்) அல்லது 108 (தமிழ்நாடு ஆம்புலன்ஸ்) அழைக்கவும் — AI உரையாடலுக்காக காத்திருக்க வேண்டாம்.\n"
            "2. அருகிலுள்ள மருத்துவமனையைக் காண 'Nearby Hospitals' பக்கத்தைத் திறக்கவும்.\n"
            "3. அடிப்படை முதலுதவி: கழுத்து அல்லது முதுகுத் தண்டு காயம் சந்தேகிக்கப்பட்டால் நபரை நகர்த்த வேண்டாம்; வெளிப்புற இரத்தப்போக்கு இருந்தால் சுத்தமான துணியால் மெதுவாக அழுத்தம் கொடுக்கவும்; சுயநினைவின்றி மூச்சு விட்டால் பாதுகாப்பான பக்கவாட்டு நிலையில் வைக்கவும்.\n"
            "குறிப்பு: AI நோயறிதல் செய்யவோ சிகிச்சை பரிந்துரைக்கவோ முடியாது."
        )
    else:
        content = (
            "EMERGENCY RESPONSE PRIORITY:\n"
            "1. Call 112 (National ERSS) or 108 (Tamil Nadu Ambulance) immediately — never delay emergency calls for AI chat.\n"
            "2. Open Nearby Hospitals or Emergency SOS to share your live GPS location with emergency contacts.\n"
            "3. Basic First-Aid Guidance (Educational):\n"
            "   - Do not move a person with suspected head, neck, or spine injury unless in immediate danger.\n"
            "   - Apply steady, direct pressure with a clean cloth to visible bleeding.\n"
            "   - Keep the person warm and monitor breathing until qualified paramedics arrive.\n"
            "Note: MediMind AI cannot diagnose injuries or prescribe treatment."
        )
    return {
        **state,
        "agent_name": "emergency_response_agent",
        "content": content,
        "citations": [
            Citation(
                title="First-Aid & Trauma Immediate Stabilization Reference",
                section="Pre-Hospital Emergency Priority",
                source="WHO / Red Cross Basic First Aid Guidance",
                score=0.95,
            )
        ],
        "safety_flags": ["EMERGENCY_PRIORITY", "NO_DELAY_TO_EMS", "NON_DIAGNOSTIC_INFO"],
        "mode": "ai_service" if settings.openai_api_key else "development_fallback",
    }


def build_medimind_graph():
    graph = StateGraph(AgentState)
    graph.add_node("supervisor", supervisor_router)
    graph.add_node("emergency", emergency_node)
    graph.add_node("emergency_response", emergency_response_node)
    graph.add_node("patient_assistant", patient_assistant_node)
    graph.add_node("medical_report", medical_report_node)
    graph.add_node("rag", rag_knowledge_node)
    graph.add_node("appointment", appointment_node)
    graph.add_node("doctor_assistant", doctor_assistant_node)
    graph.add_node("healthcare_admin", healthcare_admin_node)

    graph.set_entry_point("supervisor")
    graph.add_conditional_edges(
        "supervisor",
        lambda s: s["route"],
        {
            "emergency": "emergency",
            "emergency_response": "emergency_response",
            "patient_assistant": "patient_assistant",
            "medical_report": "medical_report",
            "rag": "rag",
            "appointment": "appointment",
            "doctor_assistant": "doctor_assistant",
            "healthcare_admin": "healthcare_admin",
        },
    )
    for node in [
        "emergency",
        "emergency_response",
        "patient_assistant",
        "medical_report",
        "rag",
        "appointment",
        "doctor_assistant",
        "healthcare_admin",
    ]:
        graph.add_edge(node, END)

    return graph.compile()


compiled_graph = build_medimind_graph()


def run_multi_agent_workflow(req: OrchestrateRequest) -> OrchestrateResponse:
    initial: AgentState = {
        "request": req,
        "route": "patient_assistant",
        "emergency_detected": False,
        "agent_name": "patient_assistant",
        "content": "",
        "citations": [],
        "safety_flags": [],
        "pending_action": None,
        "mode": "development_fallback",
    }
    final_state = compiled_graph.invoke(initial)
    return OrchestrateResponse(
        agentName=final_state["agent_name"],
        content=final_state["content"],
        citations=final_state["citations"],
        safetyFlags=final_state["safety_flags"],
        emergencyDetected=final_state["emergency_detected"],
        pendingAction=final_state["pending_action"],
        mode=final_state["mode"],
    )


def build_doctor_assist_summary(
    patient_summary: str, chief_complaint: str, recent_reports: List[Dict[str, Any]]
) -> DoctorAssistResponse:
    report_str = (
        "; ".join(
            f"{r.get('title', 'Report')} ({len(r.get('parsedTests', []))} params)"
            for r in recent_reports
        )
        or "No recent reports"
    )
    fallback = (
        "[AI CONSULTATION NOTE DRAFT — REQUIRES PHYSICIAN APPROVAL]\n"
        f"Patient Context: {patient_summary}\n"
        f"Chief Complaint: {chief_complaint or 'Not specified'}\n"
        f"Recent Labs: {report_str}\n"
        "- Subjective: Verify onset, duration, and medication adherence.\n"
        "- Objective: Record vitals and focused examination.\n"
        "- Assessment & Plan: Physician to confirm diagnosis, prescription, and follow-up."
    )
    content, _ = _call_llm_or_fallback(
        "Draft concise SOAP clinical notes for physician review.",
        f"Patient: {patient_summary}\nComplaint: {chief_complaint}\nReports: {report_str}",
        fallback,
    )
    return DoctorAssistResponse(
        draftNotes=content,
        followUpSuggestion="Schedule follow-up review in 2 weeks or sooner if symptoms worsen.",
        requiresDoctorApproval=True,
    )

