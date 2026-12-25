from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_emergency_escalation():
    resp = client.post(
        "/api/v1/agents/orchestrate",
        json={
            "user_id": "u1",
            "user_role": "patient",
            "message": "I have severe chest pain and difficulty breathing",
            "language": "en",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["emergencyDetected"] is True
    assert "EMERGENCY_ESCALATION" in data["safetyFlags"]


def test_rag_insufficient_evidence():
    resp = client.post(
        "/api/v1/rag/query",
        json={"query": "zxqvbnm nonexistent rare quantum syndrome", "language": "en"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["insufficientEvidence"] is True
    assert data["citations"] == []


def test_rag_citation_retrieval():
    resp = client.post(
        "/api/v1/rag/query",
        json={"query": "What does blood pressure systolic mean?", "language": "en"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["insufficientEvidence"] is False
    assert len(data["citations"]) >= 1


def test_emergency_response_agent():
    resp = client.post(
        "/api/v1/agents/orchestrate",
        json={
            "user_id": "u1",
            "user_role": "patient",
            "message": "There was a road accident, need nearest hospital and first aid",
            "language": "en",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["agentName"] == "emergency_response_agent"
    assert data["emergencyDetected"] is True
    assert "112" in data["content"] and "108" in data["content"]

