import hashlib
import math
from typing import List
from openai import OpenAI
from app.config import settings


def deterministic_dev_embedding(text: str, dims: int = 384) -> List[float]:
    """Deterministic unit-normalized embedding used only when OpenAI API key is absent."""
    vec = [0.0] * dims
    tokens = text.lower().split()
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:2], "big") % dims
        sign = 1.0 if digest[2] % 2 == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def embed_texts(texts: List[str]) -> tuple[List[List[float]], int, bool]:
    """Returns (vectors, dimension, is_openai)."""
    if settings.openai_api_key:
        client = OpenAI(api_key=settings.openai_api_key)
        resp = client.embeddings.create(
            model=settings.openai_embedding_model,
            input=texts,
        )
        vectors = [item.embedding for item in resp.data]
        return vectors, len(vectors[0]), True

    vectors = [deterministic_dev_embedding(t, dims=384) for t in texts]
    return vectors, 384, False

