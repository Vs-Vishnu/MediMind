# MediMind AI — REST API Reference

Base URL (Backend): `http://localhost:5000/api/v1`  
Base URL (AI Service): `http://localhost:8000/api/v1`

## 1. Authentication (`/auth`)
- `POST /auth/register` — Register a `patient` or `doctor` account.
- `POST /auth/login` — Authenticate and receive JWT `accessToken` + `refreshToken`.
- `POST /auth/refresh` — Rotate refresh token and issue fresh token pair (detects token reuse).
- `POST /auth/logout` — Revoke active refresh token.
- `POST /auth/forgot-password` — Generate password reset token.
- `POST /auth/reset-password` — Reset password with valid token.
- `GET /auth/me` — Fetch authenticated user profile.
- `PATCH /auth/preferences` — Update language (`en`/`ta`) and accessibility settings.

## 2. Patient & Family Health (`/patients`)
- `GET /patients/me` — Get patient profile and consent settings.
- `PUT /patients/me` — Update medical history, allergies, emergency contact, encrypted national ID.
- `PUT /patients/consent` — Update doctor sharing, AI consent, and data retention policy.
- `DELETE /patients/me/data` — Execute patient data deletion and deactivate account.
- `GET /patients/records` / `POST /patients/records` — View or add longitudinal health records.
- `GET/POST/PUT/DELETE /patients/family` — Manage authorized family health profiles and consent.

## 3. Doctors & Consultations (`/doctors`)
- `GET /doctors` — Public search/filter by specialization, hospital, or keyword.
- `GET /doctors/:id` — Public verified doctor detail.
- `GET /doctors/:id/slots?date=YYYY-MM-DD` — Real-time available clinic slots.
- `GET/PUT /doctors/me/profile` — Manage practitioner profile.
- `PUT /doctors/me/availability` — Manage weekly clinic schedule.
- `GET /doctors/me/patients/:patientId` — Authorized clinical history (requires active appointment relationship and patient consent).
- `POST /doctors/consultations` — Create or update consultation notes (`draft` / `finalized`).
- `PATCH /doctors/consultations/:id/approve-draft` — Explicitly approve AI-generated draft notes.
- `POST /doctors/consultations/:id/prescriptions` — Issue physician-authorized prescription.

## 4. Smart Appointments (`/appointments`)
- `GET /appointments` — Role-scoped appointment list.
- `POST /appointments` — Book an open slot (protected by slot check + MongoDB unique partial index).
- `PATCH /appointments/:id/reschedule` — Reschedule to another open slot.
- `PATCH /appointments/:id/cancel` — Cancel an appointment.
- `PATCH /appointments/:id/status` — Doctor/Admin status update.

## 5. Medical Report Intelligence (`/reports`)
- `POST /reports/upload` — Multipart upload (`PDF`, `JPG`, `JPEG`, `PNG`) with magic-byte & malware scan validation, OCR/parsing, and structured test extraction.
- `GET /reports` — List patient reports.
- `GET /reports/:id` — View report details and extracted parameters.
- `GET /reports/:id/compare` — Compare against the previous report in the same category.
- `GET /reports/:id/summary-pdf` — Download generated PDF summary.
- `DELETE /reports/:id` — Delete a medical report.

## 6. Multi-Agent AI & RAG (`/ai`)
- `POST /ai/chat` — Send message (EN/TA, optional voice transcript & report context) through LangGraph supervisor.
- `POST /ai/confirm-action` — Explicit patient confirmation checkpoint before AI appointment booking.
- `GET /ai/conversations` / `GET /ai/conversations/:id` — Retrieve persisted AI conversations.
- `POST /ai/rag/query` — Semantic search against Qdrant medical knowledge base with citations.
- `POST /ai/doctor-assist` — Generate physician-only SOAP consultation draft (requires approval).

## 7. Notifications (`/notifications`)
- `GET /notifications` — List notifications & unread count.
- `PATCH /notifications/:id/read` / `PATCH /notifications/read-all` — Mark read.

## 8. Admin Enterprise Management (`/admin`)
- `GET /admin/analytics` — Live MongoDB aggregations (patients, doctors, appointments, revenue, AI usage).
- `GET /admin/users` / `PATCH /admin/users/:id/active` — User management.
- `PATCH /admin/doctors/:id/verify` — Verify or reject doctor registrations.
- `GET/POST /admin/hospitals` & `GET/POST /admin/departments` — Manage facilities.
- `GET /admin/audit-logs` — Security & access audit trail.
- `POST /admin/rag/ingest` — Chunk and index trusted medical knowledge into Qdrant.

