import axios from 'axios';
import fs from 'fs';
import { env } from '../config/env.js';

const aiHttp = axios.create({
  baseURL: `${env.aiServiceUrl}/api/v1`,
  timeout: 15000,
});

function headers() {
  return {
    'x-internal-ai-secret': env.internalAiSecret,
  };
}

const EMERGENCY_PATTERNS = [
  /chest pain/i,
  /difficulty breathing/i,
  /shortness of breath/i,
  /unconscious/i,
  /seizure/i,
  /severe bleeding/i,
  /stroke/i,
  /slurred speech/i,
  /suicidal/i,
  /heart attack/i,
  /மார்பு வலி/,
  /மூச்சு திணறல்/,
];

const DEV_MEDICAL_KB = [
  {
    title: 'WHO Primary Care Symptom Guidance — Fever & Headache',
    section: 'Section 2.1: Fever Evaluation & Red Flags',
    source: 'WHO Primary Care Reference (Synthetic Local KB)',
    keywords: ['fever', 'headache', 'temperature', 'chills', 'காய்ச்சல்', 'தலைவலி'],
    answerEn:
      'A fever accompanied by a headache can have many common, non-specific causes such as viral upper respiratory infections, dehydration, influenza, or sinus inflammation. Because symptoms overlap across many conditions, this information is educational and not a diagnosis.',
    answerTa:
      'காய்ச்சலுடன் தலைவலி ஏற்படுவதற்கு வைரஸ் தொற்று, நீர்ச்சத்து குறைபாடு அல்லது சைனஸ் வீக்கம் போன்ற பல பொதுவான காரணங்கள் இருக்கலாம். இது மருத்துவ நோயறிதல் அல்ல; சரியான பரிசோதனைக்கு மருத்துவரை அணுகவும்.',
    followUpEn:
      'Helpful context for your doctor includes how long the fever has lasted, your measured temperature, and whether you have neck stiffness, severe light sensitivity, rash, or confusion.',
    recommendedSpecialization: 'General Medicine',
  },
  {
    title: 'American Heart Association — Understanding Blood Pressure Readings',
    section: 'Section 1.4: Systolic & Diastolic Categories',
    source: 'AHA Patient Education Reference (Synthetic Local KB)',
    keywords: ['blood pressure', 'bp', 'hypertension', 'systolic', 'diastolic', 'இரத்த அழுத்தம்'],
    answerEn:
      'Blood pressure is recorded as two numbers: systolic pressure (the top number, pressure when the heart beats) and diastolic pressure (the bottom number, pressure when the heart rests between beats). Consistent readings over multiple calm measurements are interpreted by a clinician.',
    answerTa:
      'இரத்த அழுத்தம் இரண்டு எண்களாக அளவிடப்படுகிறது: மேல் எண் (சிஸ்டாலிக் - இதயம் துடிக்கும் போது) மற்றும் கீழ் எண் (டயாஸ்டாலிக் - இதயம் ஓய்வெடுக்கும் போது). தொடர்ச்சியான அளவீடுகளை மருத்துவர் மதிப்பீடு செய்வார்.',
    followUpEn:
      'If you track home readings, sharing a 7-day log with a General Physician or Cardiologist is very helpful.',
    recommendedSpecialization: 'Cardiology',
  },
  {
    title: 'National Library of Medicine — Hemoglobin & CBC Basics',
    section: 'Section 3.2: Complete Blood Count Overview',
    source: 'MedlinePlus Lab Test Guide (Synthetic Local KB)',
    keywords: ['hemoglobin', 'cbc', 'blood count', 'wbc', 'platelet', 'hba1c', 'glucose', 'cholesterol', 'thyroid', 'tsh'],
    answerEn:
      'Laboratory panels such as Complete Blood Count (CBC), Blood Glucose/HbA1c, and Lipid Profiles compare your measured values against a laboratory-specific reference interval. Mild variations can reflect hydration, fasting status, or temporary inflammation and must be interpreted alongside your clinical history by a qualified doctor.',
    answerTa:
      'இரத்த பரிசோதனை முடிவுகள் ஆய்வக குறிப்பு வரம்புகளுடன் ஒப்பிடப்படுகின்றன. சிறிய மாறுபாடுகள் கூட உங்கள் மருத்துவ வரலாற்றின் அடிப்படையில் மருத்துவரால் மட்டுமே விளக்கப்பட வேண்டும்.',
    followUpEn:
      'You can upload your PDF or image report in the Medical Reports section for structured parameter breakdown.',
    recommendedSpecialization: 'General Medicine',
  },
];

export function detectEmergency(text = '') {
  return EMERGENCY_PATTERNS.some((pattern) => pattern.test(text));
}

function buildFallbackChatResponse({ message, language = 'en', availableDoctors = [] }) {
  const emergency = detectEmergency(message);
  const lower = message.toLowerCase();

  if (emergency) {
    return {
      agentName: 'patient_assistant',
      content:
        language === 'ta'
          ? 'அவசர எச்சரிக்கை: நீங்கள் குறிப்பிட்ட அறிகுறிகள் (உதாரணமாக மார்பு வலி, மூச்சுத் திணறல் அல்லது கடுமையான அறிகுறிகள்) உடனடி மருத்துவ கவனிப்பு தேவைப்படுவதாக இருக்கலாம். தயவுசெய்து தாமதிக்காமல் அருகிலுள்ள அவசர சிகிச்சைப் பிரிவிற்குச் செல்லவும் அல்லது உடனடியாக 108 / 112 அவசர எண்ணை அழைக்கவும்.'
          : 'URGENT SAFETY NOTICE: The symptoms you mentioned may require immediate emergency medical attention. Do not wait for chatbot follow-up—please call your local emergency number (e.g., 108 / 112 / 911) or go to the nearest hospital Emergency Department right away.',
      citations: [
        {
          title: 'Emergency Triage & Red Flag Protocol',
          section: 'Immediate Escalation Criteria',
          source: 'MediMind Clinical Safety Guardrail',
          score: 1.0,
        },
      ],
      safetyFlags: ['EMERGENCY_ESCALATION'],
      emergencyDetected: true,
      pendingAction: null,
      mode: 'development_fallback',
    };
  }

  if (/(accident|ambulance|first aid|nearest hospital|emergency|sos|108|112|விபத்து|ஆம்புலன்ஸ்|அவசர)/i.test(lower)) {
    return {
      agentName: 'emergency_response_agent',
      content:
        language === 'ta'
          ? 'அவசர உதவி முன்னுரிமை:\n1. உடனடியாக 112 (தேசிய அவசர எண்) அல்லது 108 (தமிழ்நாடு ஆம்புலன்ஸ்) அழைக்கவும்.\n2. அருகிலுள்ள மருத்துவமனையைக் காண Nearby Hospitals பக்கத்தைப் பயன்படுத்தவும்.\n3. அடிப்படை முதலுதவி: கழுத்து/முதுகு காயம் சந்தேகிக்கப்பட்டால் நகர்த்த வேண்டாம்; இரத்தப்போக்கிற்கு சுத்தமான துணியால் அழுத்தம் கொடுக்கவும்.'
          : 'EMERGENCY RESPONSE PRIORITY:\n1. Call 112 (National ERSS) or 108 (Tamil Nadu Ambulance) immediately — never delay emergency calls for AI chat.\n2. Use Nearby Hospitals or Emergency SOS to share your GPS location with consented contacts.\n3. Basic First-Aid: Do not move anyone with suspected neck/spine injury; apply gentle direct pressure to bleeding with a clean cloth.\n(Development Fallback Mode — does not diagnose or replace emergency care.)',
      citations: [
        {
          title: 'Pre-Hospital First-Aid & Emergency Priority',
          section: 'Immediate Stabilization',
          source: 'WHO / Red Cross Basic First-Aid Reference',
          score: 0.94,
        },
      ],
      safetyFlags: ['EMERGENCY_PRIORITY', 'NO_DELAY_TO_EMS', 'DEV_FALLBACK_MODE'],
      emergencyDetected: true,
      pendingAction: null,
      mode: 'development_fallback',
    };
  }

  // Appointment intent detection
  if (/(book|appointment|slot|schedule|doctor|முன்பதிவு|மருத்துவர்)/i.test(lower)) {
    const suggested = availableDoctors.slice(0, 3).map((d) => ({
      doctorId: d._id,
      name: `Dr. ${d.userId?.firstName || ''} ${d.userId?.lastName || ''}`.trim(),
      specialization: d.specialization,
      fee: d.consultationFee,
    }));

    return {
      agentName: 'appointment_agent',
      content:
        language === 'ta'
          ? 'சந்திப்பு முன்பதிவு செய்ய நான் உதவ முடியும். கீழே உள்ள மருத்துவர்களில் ஒருவரைத் தேர்ந்தெடுத்து, தேதி மற்றும் நேரத்தை உறுதிப்படுத்திய பிறகே முன்பதிவு செய்யப்படும். [Development Fallback Mode: AI சேவை இணைக்கப்படாததால் அடிப்படை முன்பதிவு வழிகாட்டல் காட்டப்படுகிறது]'
          : 'I can help you find a doctor and check available appointment slots. Before I book, reschedule, or cancel any appointment, I will always ask for your explicit confirmation. Please choose a doctor below or open the Smart Appointments page to pick a date and time.',
      citations: [],
      safetyFlags: ['CONFIRMATION_REQUIRED_FOR_BOOKING', 'DEV_FALLBACK_MODE'],
      emergencyDetected: false,
      pendingAction:
        suggested.length > 0
          ? {
              type: 'suggest_doctors',
              requiresConfirmation: true,
              doctors: suggested,
            }
          : null,
      mode: 'development_fallback',
    };
  }

  const matchedKb = DEV_MEDICAL_KB.find((item) =>
    item.keywords.some((kw) => lower.includes(kw))
  );

  if (matchedKb) {
    const body = language === 'ta' ? matchedKb.answerTa : matchedKb.answerEn;
    const followUp =
      language === 'ta'
        ? 'மேலும் துல்லியமான ஆலோசனைக்கு தகுதிவாய்ந்த மருத்துவரை அணுகவும்.'
        : matchedKb.followUpEn;
    return {
      agentName: 'medical_knowledge_rag',
      content: `${body}\n\n${followUp}\n\nNote: This response is provided in Development Fallback Mode (not live LLM medical analysis) and does not replace a qualified physician.`,
      citations: [
        {
          title: matchedKb.title,
          section: matchedKb.section,
          source: matchedKb.source,
          score: 0.89,
        },
      ],
      safetyFlags: ['NON_DIAGNOSTIC_INFO', 'DEV_FALLBACK_MODE'],
      emergencyDetected: false,
      pendingAction: null,
      mode: 'development_fallback',
    };
  }

  return {
    agentName: 'patient_assistant',
    content:
      language === 'ta'
        ? 'வணக்கம்! நான் MediMind AI சுகாதார உதவியாளர். பொதுவான மருத்துவத் தகவல்கள், ஆய்வக அறிக்கை விளக்கங்கள் மற்றும் மருத்துவர் சந்திப்பு முன்பதிவில் உதவ முடியும். அறிகுறிகள் நீடித்தால் அல்லது கடுமையாக இருந்தால் தகுதிவாய்ந்த மருத்துவரை அணுகவும். (Development Fallback Mode)'
        : 'Hello! I am the MediMind AI Healthcare Assistant. I can help explain general medical terminology, guide you through uploaded lab reports, or help you find a verified doctor. Please remember I cannot diagnose conditions or prescribe medication—always consult a qualified doctor for medical decisions. (Development Fallback Mode)',
    citations: [],
    safetyFlags: ['INSUFFICIENT_EVIDENCE_GUARD', 'DEV_FALLBACK_MODE'],
    emergencyDetected: false,
    pendingAction: null,
    mode: 'development_fallback',
  };
}

function parseReportTextFallback(rawText = '', category = 'General Laboratory Reports') {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedTests = [];
  const lineRegex =
    /^([A-Za-z0-9\s\-()/]+?):\s*([0-9]+(?:\.[0-9]+)?)\s*([A-Za-z/%µμ^0-9]*)\s*(?:\((?:Ref|Reference|Range)[:\s]*([0-9.<>\-\s]+)\))?/i;

  for (const line of lines) {
    const match = line.match(lineRegex);
    if (!match) continue;

    const testName = match[1].trim();
    const result = match[2].trim();
    const numericValue = Number.parseFloat(result);
    const unit = (match[3] || '').trim();
    const refRaw = (match[4] || '').trim();

    let referenceMin = null;
    let referenceMax = null;
    let status = 'unknown';

    if (refRaw) {
      const rangeMatch = refRaw.match(/([0-9]+(?:\.[0-9]+)?)\s*-\s*([0-9]+(?:\.[0-9]+)?)/);
      const ltMatch = refRaw.match(/<\s*([0-9]+(?:\.[0-9]+)?)/);
      if (rangeMatch) {
        referenceMin = Number.parseFloat(rangeMatch[1]);
        referenceMax = Number.parseFloat(rangeMatch[2]);
        if (numericValue < referenceMin || numericValue > referenceMax) {
          status = 'attention';
        } else {
          status = 'normal';
        }
      } else if (ltMatch) {
        referenceMin = 0;
        referenceMax = Number.parseFloat(ltMatch[1]);
        status = numericValue >= referenceMax ? 'attention' : 'normal';
      }
    }

    parsedTests.push({
      testName,
      result,
      numericValue: Number.isFinite(numericValue) ? numericValue : null,
      unit,
      referenceRange: refRaw || 'Not supplied in report',
      referenceMin,
      referenceMax,
      status,
      explanation:
        status === 'normal'
          ? 'Measured value falls within the reference interval supplied on this document.'
          : status === 'attention'
          ? 'Measured value is outside the reference interval supplied on this document. Please review with a qualified healthcare professional.'
          : 'Reference interval was not supplied in the extracted text; no range was inferred.',
      explanationTa:
        status === 'normal'
          ? 'ஆய்வக குறிப்பு வரம்பிற்குள் உள்ளது.'
          : status === 'attention'
          ? 'குறிப்பு வரம்பிற்கு வெளியே உள்ளது; தகுதிவாய்ந்த மருத்துவரிடம் ஆலோசிக்கவும்.'
          : 'குறிப்பு வரம்பு ஆவணத்தில் வழங்கப்படவில்லை.',
    });
  }

  const attentionCount = parsedTests.filter((t) => t.status === 'attention').length;

  return {
    extractedText: rawText || `[Uploaded ${category} file processed in Development Fallback Mode]`,
    parsedTests,
    aiSummary:
      parsedTests.length > 0
        ? `Extracted ${parsedTests.length} test parameter(s) using the Development Fallback Parser (${attentionCount} outside supplied reference ranges). Abnormal or unclear results require interpretation by a qualified doctor.`
        : 'No structured numeric test lines were detected automatically in this file during Development Fallback Mode. Please inspect the uploaded document directly or connect the Python OCR AI service.',
    aiSummaryTa:
      parsedTests.length > 0
        ? `${parsedTests.length} பரிசோதனை அளவுகள் பிரித்தெடுக்கப்பட்டன (${attentionCount} வரம்பிற்கு வெளியே). தகுதிவாய்ந்த மருத்துவரிடம் கலந்தாலோசிக்கவும்.`
        : 'கட்டமைக்கப்பட்ட பரிசோதனை வரிகள் கண்டறியப்படவில்லை.',
    analysisMode: 'development_fallback',
    isVerifiedMedicalAnalysis: false,
  };
}

export async function orchestrateAgentChat({
  user,
  conversationId,
  message,
  language,
  history = [],
  availableDoctors = [],
  reportContext = null,
}) {
  try {
    const response = await aiHttp.post(
      '/agents/orchestrate',
      {
        user_id: user._id.toString(),
        user_role: user.role,
        conversation_id: conversationId?.toString() || '',
        message,
        language,
        history,
        available_doctors: availableDoctors.map((d) => ({
          id: d._id.toString(),
          name: `Dr. ${d.userId?.firstName || ''} ${d.userId?.lastName || ''}`.trim(),
          specialization: d.specialization,
          fee: d.consultationFee,
        })),
        report_context: reportContext,
      },
      { headers: headers() }
    );
    return {
      ...response.data,
      mode: 'ai_service',
    };
  } catch {
    return buildFallbackChatResponse({ message, language, availableDoctors });
  }
}

export async function analyzeMedicalReportFile({
  filePath,
  fileName,
  mimeType,
  category,
  language = 'en',
}) {
  try {
    const fileBuffer = fs.readFileSync(filePath);
    const response = await aiHttp.post(
      '/reports/analyze',
      {
        file_name: fileName,
        mime_type: mimeType,
        category,
        language,
        file_base64: fileBuffer.toString('base64'),
      },
      { headers: headers(), timeout: 25000 }
    );
    return {
      ...response.data,
      analysisMode: 'ai_service',
    };
  } catch {
    let rawText = '';
    if (mimeType === 'application/pdf') {
      const content = fs.readFileSync(filePath, 'latin1');
      // Attempt lightweight readable text extraction from uncompressed PDF streams for dev mode
      const readable = content.match(/[A-Za-z0-9:.\-/()% ]{8,}/g);
      rawText = readable ? readable.slice(0, 60).join('\n') : '';
    }
    return parseReportTextFallback(rawText, category);
  }
}

export async function queryMedicalRag({ query, language = 'en', topK = 4 }) {
  try {
    const response = await aiHttp.post(
      '/rag/query',
      { query, language, top_k: topK },
      { headers: headers() }
    );
    return { ...response.data, mode: 'ai_service' };
  } catch {
    const lower = query.toLowerCase();
    const hits = DEV_MEDICAL_KB.filter((item) =>
      item.keywords.some((kw) => lower.includes(kw))
    );
    return {
      answer:
        hits.length > 0
          ? hits[0].answerEn
          : 'Insufficient verified knowledge chunks matched your query in Development Fallback Mode. Please avoid unsupported assumptions and consult a medical professional.',
      citations: hits.map((h) => ({
        title: h.title,
        section: h.section,
        source: h.source,
        score: 0.85,
      })),
      insufficientEvidence: hits.length === 0,
      mode: 'development_fallback',
    };
  }
}

export async function generateDoctorNoteDraft({
  patientSummary,
  chiefComplaint,
  recentReports = [],
}) {
  try {
    const response = await aiHttp.post(
      '/doctor-assist/summarize',
      {
        patient_summary: patientSummary,
        chief_complaint: chiefComplaint,
        recent_reports: recentReports,
      },
      { headers: headers() }
    );
    return { ...response.data, mode: 'ai_service' };
  } catch {
    const reportBullet =
      recentReports.length > 0
        ? `Recent Lab Highlights: ${recentReports
            .map((r) => `${r.title} (${r.parsedTests?.length || 0} tests)`)
            .join('; ')}.`
        : 'No recent uploaded lab reports attached.';

    return {
      draftNotes: `[AI DRAFT — REQUIRES PHYSICIAN REVIEW & APPROVAL]\nChief Complaint: ${
        chiefComplaint || 'Routine evaluation'
      }\nPatient Context: ${patientSummary}\n${reportBullet}\nSuggested Documentation Structure:\n- Subjective: Review symptom onset, severity, and medication adherence.\n- Objective: Record clinic vitals and physical exam findings.\n- Assessment & Plan: Physician to determine diagnosis, labs, and follow-up timeline.`,
      followUpSuggestion: 'Consider follow-up review in 2-4 weeks as clinically indicated.',
      mode: 'development_fallback',
    };
  }
}

