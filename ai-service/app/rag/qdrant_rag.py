import uuid
from typing import Dict, List
from langchain_text_splitters import RecursiveCharacterTextSplitter
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams

from app.config import settings
from app.embeddings.provider import embed_texts
from app.schemas.contracts import Citation, RagIngestRequest, RagQueryResponse

# Seed corpus stored in memory if Qdrant is offline in dev mode
DEFAULT_TRUSTED_DOCS = [
    {
        "title": "WHO Primary Care Fever & Headache Triage Reference",
        "section": "Section 2.1 — Initial Evaluation & Emergency Red Flags",
        "source": "WHO Integrated Management Reference (Synthetic Corpus)",
        "category": "General Medicine",
        "license": "CC BY-NC-SA 3.0 IGO",
        "text": (
            "Fever combined with headache commonly occurs in viral upper respiratory infections, "
            "influenza, dehydration, or sinusitis. Red flag warning signs requiring immediate "
            "emergency care include stiff neck, confusion, persistent vomiting, rash that does not "
            "fade under pressure, seizures, severe sudden thunderclap headache, or difficulty breathing."
        ),
    },
    {
        "title": "American Heart Association — Blood Pressure Understanding",
        "section": "Section 1.4 — Systolic and Diastolic Readings",
        "source": "AHA Patient Education Guide (Synthetic Corpus)",
        "category": "Cardiology",
        "license": "Educational Reference",
        "text": (
            "Blood pressure measures the force of blood pushing against artery walls. Systolic "
            "pressure (top number) indicates pressure during heart contraction; diastolic pressure "
            "(bottom number) indicates pressure when the heart rests between beats. Multiple calm "
            "readings are evaluated by a physician before diagnosing hypertension."
        ),
    },
    {
        "title": "MedlinePlus Laboratory Test Reference — CBC, Glucose & Lipids",
        "section": "Section 3.2 — Interpreting Reference Intervals",
        "source": "National Library of Medicine Educational Summary (Synthetic Corpus)",
        "category": "Laboratory Medicine",
        "license": "Public Domain",
        "text": (
            "Complete Blood Count evaluates hemoglobin, white blood cells, and platelets. "
            "HbA1c reflects average blood glucose over 2 to 3 months. Reference intervals vary by "
            "laboratory methodology, age, and clinical context; out-of-range values always require "
            "interpretation by a qualified healthcare professional."
        ),
    },
]


class MedicalKnowledgeRAG:
    def __init__(self) -> None:
        self.splitter = RecursiveCharacterTextSplitter(chunk_size=600, chunk_overlap=100)
        self.in_memory_chunks: List[Dict] = []
        self._seed_in_memory()

    def _seed_in_memory(self) -> None:
        for doc in DEFAULT_TRUSTED_DOCS:
            for idx, chunk in enumerate(self.splitter.split_text(doc["text"])):
                self.in_memory_chunks.append({**doc, "chunk_index": idx, "text": chunk})

    def _get_qdrant(self) -> QdrantClient | None:
        try:
            client = QdrantClient(
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key or None,
                timeout=3.0,
            )
            client.get_collections()
            return client
        except Exception:
            return None

    def ingest_document(self, req: RagIngestRequest) -> Dict:
        chunks = self.splitter.split_text(req.text)
        vectors, dims, _ = embed_texts(chunks)

        for idx, chunk in enumerate(chunks):
            self.in_memory_chunks.append(
                {
                    "title": req.title,
                    "source": req.source,
                    "section": req.section,
                    "category": req.category,
                    "license": req.license,
                    "chunk_index": idx,
                    "text": chunk,
                }
            )

        client = self._get_qdrant()
        if client is not None:
            existing = [c.name for c in client.get_collections().collections]
            if settings.qdrant_collection not in existing:
                client.create_collection(
                    collection_name=settings.qdrant_collection,
                    vectors_config=VectorParams(size=dims, distance=Distance.COSINE),
                )
            points = [
                PointStruct(
                    id=str(uuid.uuid4()),
                    vector=vectors[idx],
                    payload={
                        "title": req.title,
                        "source": req.source,
                        "section": req.section,
                        "category": req.category,
                        "license": req.license,
                        "chunk_index": idx,
                        "text": chunks[idx],
                    },
                )
                for idx in range(len(chunks))
            ]
            client.upsert(collection_name=settings.qdrant_collection, points=points)
            return {"status": "ingested_qdrant", "chunks": len(chunks)}

        return {"status": "ingested_memory_fallback", "chunks": len(chunks)}

    def query(self, query_text: str, language: str = "en", top_k: int = 4) -> RagQueryResponse:
        query_vecs, _, _ = embed_texts([query_text])
        client = self._get_qdrant()

        hits: List[Dict] = []
        if client is not None:
            try:
                results = client.search(
                    collection_name=settings.qdrant_collection,
                    query_vector=query_vecs[0],
                    limit=top_k,
                )
                for res in results:
                    if res.score >= 0.25:
                        hits.append({**(res.payload or {}), "score": float(res.score)})
            except Exception:
                hits = []

        if not hits:
            q_tokens = set(query_text.lower().split())
            scored = []
            for item in self.in_memory_chunks:
                text_tokens = set((item["text"] + " " + item["title"]).lower().split())
                overlap = len(q_tokens & text_tokens)
                if overlap > 0:
                    score = min(0.95, 0.35 + overlap * 0.12)
                    scored.append({**item, "score": round(score, 2)})
            scored.sort(key=lambda x: x["score"], reverse=True)
            hits = scored[:top_k]

        if not hits:
            msg = (
                "Insufficient evidence in the verified medical knowledge base to answer this "
                "question safely. MediMind AI does not make unsupported medical claims; please "
                "consult a qualified healthcare professional."
            )
            return RagQueryResponse(answer=msg, citations=[], insufficientEvidence=True)

        citations = [
            Citation(
                title=h.get("title", "Medical Knowledge Document"),
                section=h.get("section", ""),
                source=h.get("source", ""),
                score=round(float(h.get("score", 0.0)), 3),
            )
            for h in hits
        ]

        context_summary = " ".join(h.get("text", "") for h in hits[:2])
        if language == "ta":
            answer = (
                f"நம்பகமான மருத்துவக் குறிப்புகளின் அடிப்படையில்: {context_summary}\n\n"
                "குறிப்பு: இது பொதுவான மருத்துவத் தகவல் மட்டுமே; நோயறிதல் அல்ல. தகுதிவாய்ந்த மருத்துவரை அணுகவும்."
            )
        else:
            answer = (
                f"Based on retrieved medical reference sections: {context_summary}\n\n"
                "Note: This educational summary is grounded in the cited reference documents and does not replace professional medical evaluation."
            )

        return RagQueryResponse(answer=answer, citations=citations, insufficientEvidence=False)


rag_service = MedicalKnowledgeRAG()

