<<<<<<< HEAD
# MediMind AI — Enterprise AI-Powered Intelligent Healthcare Ecosystem

MediMind AI is a full-stack, accessibility-first intelligent healthcare platform connecting **Patients**, **Doctors**, **Hospital Administrators**, and **Specialized Multi-Agent AI Assistants** (powered by MERN, FastAPI, LangChain, LangGraph, Qdrant, and Socket.IO).

> **Clinical Safety Principle:** MediMind AI assists patients and clinicians with education, report organization, and workflows. It never replaces qualified medical professionals, never diagnoses, never prescribes, and immediately escalates emergency red-flag symptoms.

---

## Core Architecture

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Redux Toolkit, React Router, Recharts, Framer Motion, Web Speech API (Voice AI), WCAG 2.2 AA accessibility (Light / Dark / High-Contrast themes, adjustable text scale, English & தமிழ்).
- **Healthcare Backend (`backend/`)**: Node.js, Express, MongoDB + Mongoose (16 collections), JWT + refresh token rotation, RBAC, AES-256-GCM field encryption, Socket.IO real-time notifications, PDFKit report summaries, double-booking database partial unique index.
- **AI Service (`ai-service/`)**: Python FastAPI, Pydantic v2, LangGraph 6-Agent Supervisor (`patient_assistant`, `medical_report_agent`, `medical_knowledge_rag`, `appointment_agent`, `doctor_assistant`, `healthcare_admin`), Qdrant vector RAG with citations and insufficient-evidence guard, PDF/Image OCR lab extractor.
- **Infrastructure (`infrastructure/`, `docker-compose.yml`)**: MongoDB, Redis, Qdrant, Nginx reverse proxy, and GitHub Actions CI.

---

## Quick Start (Local Development)

### 1. Configure Environment
```bash
cp .env.example .env
```
If `OPENAI_API_KEY` or Qdrant is not set locally, MediMind AI explicitly runs in `development_fallback` mode and marks all fallback outputs transparently (`isVerifiedMedicalAnalysis: false`).

### 2. Start Healthcare Backend
```bash
cd backend
npm install
npm run seed   # Populates synthetic hospitals, doctors, patient, reports & appointments
npm run dev
```

### 3. Start Python AI Service (Optional if Python 3.11+ & Qdrant are installed)
```bash
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 5. Docker Compose (Full Stack)
```bash
docker compose up --build
```

---

## Synthetic Demo Credentials
All synthetic development accounts use password **`MediMind@123`**:
- **Patient:** `patient@medimind.ai`
- **Verified Doctor:** `dr.karthik@medimind.ai`
- **Admin:** `admin@medimind.ai`

---

## Running Tests
- **Backend (MongoDB integration suite):** `cd backend && npm test`
- **Frontend build & TypeScript:** `cd frontend && npx tsc --noEmit && npm run build`
- **AI Service (pytest):** `cd ai-service && pytest`

See [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [API.md](docs/API.md) for detailed technical specifications.

=======
# MediMind
>>>>>>> 0e87ad1ce8ac7f0832f093c5f2db7532d2b429b0
