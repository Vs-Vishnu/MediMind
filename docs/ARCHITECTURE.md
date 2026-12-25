# MediMind AI — Enterprise System Architecture & Design Specification

## 1. System Architecture Overview

MediMind AI uses a decoupled **three-tier microservices architecture** designed for healthcare security, horizontal scalability, and strict clinical safety boundaries:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React 19 + TypeScript + Vite)             │
│  Tailwind CSS v4 • Redux Toolkit • React Router • Recharts • Framer Motion │
│  WCAG 2.2 AA • Light / Dark / High-Contrast • English + தமிழ் (Tamil)       │
│  Web Speech API Voice AI • Socket.IO Client • Axios Interceptors           │
└───────────────────────────────┬──────────────────────────┬─────────────────┘
                                │ HTTPS / REST + WS        │
                                ▼                          │
┌──────────────────────────────────────────────────────────┴─────────────────┐
│                   CORE HEALTHCARE BACKEND (Node.js + Express)               │
│  JWT + Refresh Token Rotation • RBAC (Patient, Doctor, Admin, AI_Assistant)│
│  Zod/Express Validation • Rate Limiting • Helmet • CORS • Audit Middleware │
│  Double-Booking Prevention (MongoDB Unique Partial Index + Slot Locking)   │
│  Socket.IO Real-Time Notifications & Consultation Updates                  │
│  Encrypted Sensitive Fields (AES-256-GCM) • S3-Compatible / Local Storage  │
└──────────────┬─────────────────────────┬─────────────────────────┬─────────┘
               │ Mongoose ODM            │ Internal Service Token  │ Redis
               ▼                         ▼                         ▼
┌──────────────────────┐   ┌───────────────────────────────┐   ┌─────────────┐
│   MongoDB 8.x        │   │   AI SERVICE (Python FastAPI) │   │    Redis    │
│  16 Core Collections │   │  LangGraph 6-Agent Supervisor │   │ Rate Limits │
│  Encrypted PII/PHI   │   │  Medical Report OCR & Parser  │   │ Cache/Queue │
│  Immutable AuditLogs │   │  RAG Pipeline + Citations     │   └─────────────┘
└──────────────────────┘   │  Emergency Escalation Guard   │
                           └───────────────┬───────────────┘
                                           │
                                           ▼
                           ┌───────────────────────────────┐
                           │     Qdrant Vector Database    │
                           │  medimind_medical_knowledge   │
                           │  Cosine Similarity + Metadata │
                           └───────────────────────────────┘
```

### Trust & Safety Boundaries
- **No direct AI-to-Database access**: The Python AI service never connects directly to MongoDB. Authorized context (e.g., patient summary, doctor availability, report text) is fetched by the Node.js backend after strict RBAC and consent checks and passed to the AI service with scoped request tokens.
- **Clinical Guardrails**: Every AI output enforces safety disclaimers, prohibits definitive diagnoses or prescriptions, validates against hallucinated lab ranges, and triggers immediate emergency triage banners for red-flag symptoms.
- **Development Mode Transparency**: When `OPENAI_API_KEY` or Qdrant is not configured, the AI service runs in an explicitly labeled `development_fallback` mode (`isVerifiedMedicalAnalysis: false`) so mock/heuristic outputs are never misrepresented as clinical LLM analysis.

---

## 2. Database Design (MongoDB — 16 Collections)

1. **`users`**: Core identity (`email`, `passwordHash`, `role` [`patient`, `doctor`, `admin`, `ai_assistant`], `firstName`, `lastName`, `phone`, `preferredLanguage` [`en`, `ta`], `accessibilityPrefs` `{ theme, fontSize, highContrast, reducedMotion, screenReaderHints }`, `refreshTokenHashes`, `isActive`, `isEmailVerified`, `lastLoginAt`).
2. **`patients`**: Linked 1:1 to `users` (`userId`, `dateOfBirth`, `gender`, `bloodGroup`, `allergies[]`, `chronicConditions[]`, `emergencyContact`, `address`, `consentSettings` `{ shareWithDoctors, aiProcessingConsent, dataRetentionDays }`, `encryptedNationalId`).
3. **`doctors`**: Linked 1:1 to `users` (`userId`, `hospitalId`, `departmentId`, `specialization`, `qualifications[]`, `registrationNumber`, `experienceYears`, `consultationFee`, `languages[]`, `verificationStatus` [`pending`, `verified`, `rejected`], `availability[]` `{ dayOfWeek, startTime, endTime, slotDurationMinutes }`, `bio`, `rating`, `totalReviews`).
4. **`hospitals`**: Hospital directory (`name`, `code`, `address`, `city`, `state`, `phone`, `email`, `accreditation`, `departments[]`, `isActive`).
5. **`departments`**: Clinical departments (`hospitalId`, `name`, `code`, `description`, `headDoctorId`, `isActive`).
6. **`appointments`**: Smart booking (`patientId`, `familyMemberId`, `doctorId`, `hospitalId`, `departmentId`, `appointmentDate`, `startTime`, `endTime`, `status` [`pending`, `confirmed`, `completed`, `cancelled`, `rescheduled`, `no_show`], `type` [`in_person`, `video`, `follow_up`], `reason`, `aiPreScreenSummary`, `cancellationReason`, `bookedBy`).
   - **Double-booking safeguard**: Compound unique partial index on `{ doctorId: 1, appointmentDate: 1, startTime: 1 }` where `status` is in `['pending', 'confirmed', 'rescheduled']`.
7. **`medicalreports`**: Uploaded lab documents (`patientId`, `familyMemberId`, `uploadedBy`, `category`, `title`, `fileName`, `mimeType`, `fileSize`, `storageKey`, `checksumSha256`, `scanStatus` [`clean`, `flagged`, `pending`], `extractedText`, `parsedTests[]` `{ testName, value, numericValue, unit, referenceRange, status, explanation }`, `aiSummary`, `analysisMode`, `reportDate`).
8. **`medicalrecords`**: Structured longitudinal records (`patientId`, `familyMemberId`, `recordType` [`vitals`, `diagnosis`, `immunization`, `procedure`, `allergy`], `title`, `details`, `recordedBy`, `recordedAt`, `attachments[]`).
9. **`consultations`**: Doctor clinical documentation (`appointmentId`, `patientId`, `doctorId`, `chiefComplaint`, `clinicalNotes`, `aiDraftNotes`, `aiDraftApproved`, `diagnosisSummary`, `followUpDate`, `status` [`draft`, `finalized`]).
10. **`prescriptions`**: Doctor-authorized prescriptions (`consultationId`, `patientId`, `doctorId`, `medications[]` `{ name, dosage, frequency, duration, instructions }`, `issuedAt`, `validUntil`, `notes`).
11. **`notifications`**: User alerts (`userId`, `type`, `title`, `titleTa`, `message`, `messageTa`, `priority`, `isRead`, `actionUrl`, `metadata`).
12. **`conversations`**: AI & care threads (`userId`, `title`, `language`, `activeAgent`, `contextScope`, `lastMessageAt`, `isArchived`).
13. **`messages`**: Chat turns (`conversationId`, `sender` [`user`, `assistant`, `system`], `agentName`, `content`, `language`, `citations[]`, `safetyFlags[]`, `pendingAction`, `voiceTranscript`, `tokensUsed`).
14. **`familymembers`**: Patient-managed dependents (`primaryUserId`, `fullName`, `relationship`, `dateOfBirth`, `gender`, `bloodGroup`, `allergies[]`, `consentGranted`, `consentUpdatedAt`, `accessLevel`).
15. **`aiinteractions`**: AI telemetry & safety audit (`userId`, `conversationId`, `agentName`, `intent`, `language`, `latencyMs`, `tokensUsed`, `mode`, `emergencyDetected`, `citationsCount`, `humanConfirmationRequired`).
16. **`auditlogs`**: Immutable security trail (`actorId`, `actorRole`, `action`, `resourceType`, `resourceId`, `ipAddress`, `userAgent`, `statusCode`, `details`, `createdAt`).

### Qdrant Vector Collection
- Collection: `medimind_medical_knowledge`
- Vector size: `1536` (OpenAI `text-embedding-3-small`) or `384` (local deterministic/hash fallback in dev mode)
- Distance: `Cosine`
- Payload schema: `{ document_id, title, source, section, page, category, language, chunk_index, text, license }`

---

## 3. Folder Structure

```
medimind-ai/
├── frontend/                  # React + TypeScript + Vite + Tailwind CSS
│   └── src/
│       ├── components/        # Reusable accessible UI primitives & domain cards
│       ├── pages/             # Landing, Auth, Patient, Doctor, Admin workspaces
│       ├── layouts/           # Sidebar + Mobile BottomNav + Floating AI trigger
│       ├── features/          # i18n (EN/TA), theme/accessibility, chat, reports
│       ├── services/          # Axios API client & Socket.IO service
│       ├── hooks/             # Voice AI (STT/TTS), debounced search, media query
│       ├── store/             # Redux Toolkit slices (auth, ui, notifications)
│       ├── routes/            # Role-protected routes
│       └── utils/             # Formatters, validators, PDF export
├── backend/                   # Node.js + Express + MongoDB + Socket.IO
│   └── src/
│       ├── config/            # Env, DB, Redis, Logger
│       ├── controllers/       # Route handlers
│       ├── models/            # 16 Mongoose schemas + indexes
│       ├── routes/            # REST API routers
│       ├── middleware/        # Auth, RBAC, RateLimit, Upload, Audit, Error
│       ├── services/          # Auth, Encryption, Appointments, AI Bridge, Seed
│       ├── validators/        # Zod request validation schemas
│       └── utils/             # Token helpers, response envelopes, errors
├── ai-service/                # Python + FastAPI + LangChain + LangGraph + Qdrant
│   └── app/
│       ├── agents/            # 6 specialized LangGraph agents + supervisor
│       ├── rag/               # Chunking, ingestion, Qdrant semantic retrieval
│       ├── embeddings/        # OpenAI & dev fallback embedding providers
│       ├── document_processing/# PDF/Image OCR & structured lab parser
│       ├── workflows/         # Compiled LangGraph state machine
│       ├── api/               # FastAPI routers (/chat, /reports, /rag, /health)
│       ├── schemas/           # Pydantic v2 contracts
│       └── services/          # Safety guardrails, Tamil translator, memory
├── infrastructure/
│   ├── docker/                # Dockerfiles & Nginx reverse proxy
│   └── qdrant/                # Qdrant config & seed medical corpus
├── docs/                      # Architecture, API reference, Deployment guide
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 4. API Architecture

### Node.js Backend (`/api/v1`)
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`
- `GET/PUT /patients/me`, `GET/POST/PUT/DELETE /patients/family`, `GET/POST /patients/records`, `PUT /patients/consent`
- `GET /doctors`, `GET /doctors/:id`, `GET /doctors/:id/slots`, `PUT /doctors/me/profile`, `PUT /doctors/me/availability`, `GET /doctors/me/patients/:patientId`
- `GET/POST /appointments`, `PATCH /appointments/:id/reschedule`, `PATCH /appointments/:id/cancel`, `PATCH /appointments/:id/status`
- `POST /reports/upload`, `GET /reports`, `GET /reports/:id`, `GET /reports/:id/compare`, `GET /reports/:id/summary-pdf`, `DELETE /reports/:id`
- `GET/POST /consultations`, `PATCH /consultations/:id/approve-draft`, `POST /consultations/:id/prescriptions`
- `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- `POST /ai/chat`, `GET /ai/conversations`, `GET /ai/conversations/:id`, `POST /ai/confirm-action`, `POST /ai/doctor-assist`
- `GET /admin/analytics`, `GET /admin/users`, `PATCH /admin/doctors/:id/verify`, `GET/POST/PUT /admin/hospitals`, `GET/POST /admin/departments`, `GET /admin/audit-logs`, `POST /admin/rag/ingest`

### Python AI Service (`/api/v1`)
- `GET /health`
- `POST /agents/orchestrate` (LangGraph supervisor routing across 6 agents)
- `POST /reports/analyze` (OCR + test extraction + comparison + safe explanation)
- `POST /rag/ingest` (PDF/text chunking -> embeddings -> Qdrant upsert)
- `POST /rag/query` (Semantic search + citations + insufficient-evidence guard)
- `POST /doctor-assist/summarize` (Draft clinical summary & consultation notes)
- `POST /admin-assist/insights` (Non-clinical operational summary)

---

## 5. Multi-Agent AI Architecture (LangGraph)

```
User / System Request
        │
        ▼
[Supervisor Router & Emergency Guard]
  ├── Red-flag symptom? ──► Immediate Emergency Escalation (911/108/112)
  ├── Lab report intent? ──► Agent 2: Medical Report Agent
  ├── Clinical knowledge? ──► Agent 3: Medical Knowledge RAG Agent (Qdrant)
  ├── Booking/slots?     ──► Agent 4: Appointment Agent (Human Confirmation Gate)
  ├── Doctor workspace?  ──► Agent 5: Doctor Assistant Agent (Draft-Only Gate)
  ├── Admin analytics?   ──► Agent 6: Healthcare Admin Agent (Non-Clinical)
  └── General / Tamil?   ──► Agent 1: Patient Assistant Agent
```

---

## 6. UI/UX Design System

- **Typography**: `Inter` (English) + `Noto Sans Tamil` (Tamil) loaded via Google Fonts with `font-display: swap`.
- **Color Tokens**:
  - Primary Medical Blue `#0B5ED7`, Soft Sky `#E8F2FF`, Modern Teal `#0D9488`, Soft Mint `#ECFDF5`.
  - Status pairs always paired with **icon + text badge + aria-label** (never color alone): Normal (`#15803D`), Attention (`#B45309`), Urgent (`#B91C1C`), Info (`#1D4ED8`).
- **3 Display Modes**: Light, Dark, High-Contrast (`data-theme="light|dark|high-contrast"`), plus 3 text scale presets (`normal`, `large`, `xlarge`) and `reduced-motion` support.
- **Navigation**: Responsive desktop sidebar + mobile fixed bottom bar + floating AI Assistant launcher on patient routes.

---

## 7. Development Roadmap (12 Phases)

1. Architecture, DB schema, folder structure, API & AI specs
2. Monorepo scaffolding (frontend, backend, ai-service, infra)
3. JWT Auth, refresh rotation, RBAC & role-based shell dashboards
4. Patient, Doctor, Admin & Hospital/Department management + DB seeding
5. Smart Appointment Management + double-booking prevention + Socket.IO
6. AI Patient Assistant (EN/TA, safety rules, conversation persistence)
7. AI Medical Report Analyzer (upload, OCR/parsing, comparison, PDF summary)
8. Qdrant + RAG Medical Knowledge ingestion & citation-backed retrieval
9. LangGraph 6-agent orchestration & human confirmation checkpoints
10. Voice AI Assistant (Speech-to-Text, Text-to-Speech, EN/TA mic UI)
11. Admin Analytics (Recharts), Notifications, Family Health & Consent Controls
12. Security hardening, automated tests (Frontend/Backend/AI), Docker & README

