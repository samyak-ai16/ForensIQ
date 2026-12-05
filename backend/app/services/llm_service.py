"""Provider-agnostic LLM and embedding service (default: Gemini REST API)."""

import hashlib
import math
from abc import ABC, abstractmethod

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

EMBEDDING_DIM = 768


class LLMService(ABC):
    """Abstract provider-agnostic interface for text generation and 768-d embeddings."""

    @abstractmethod
    def generate(self, system_prompt: str, user_prompt: str) -> str:
        """Generate a text response given system instructions and a user prompt."""

    @abstractmethod
    def embed(self, text: str) -> list[float]:
        """Return a 768-dimensional embedding vector for the input text."""


class GeminiLLMService(LLMService):
    """Google Gemini API client using httpx (configured via GEMINI_* env vars)."""

    BASE_URL = "https://generativelanguage.googleapis.com/v1beta"

    def __init__(
        self,
        api_key: str | None = None,
        chat_model: str | None = None,
        embedding_model: str | None = None,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.api_key = (settings.GEMINI_API_KEY if api_key is None else api_key).strip()
        self.chat_model = chat_model or settings.GEMINI_CHAT_MODEL
        self.embedding_model = embedding_model or settings.GEMINI_EMBEDDING_MODEL
        self._http_client = http_client

    def _require_key(self) -> None:
        if not self.api_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="LLM provider is not configured (GEMINI_API_KEY missing)",
            )

    def _post(self, url: str, json_body: dict) -> httpx.Response:
        headers = {"x-goog-api-key": self.api_key}
        if self._http_client is not None:
            return self._http_client.post(url, json=json_body, headers=headers, timeout=30.0)
        with httpx.Client(timeout=30.0) as client:
            return client.post(url, json=json_body, headers=headers)

    def generate(self, system_prompt: str, user_prompt: str) -> str:
        self._require_key()
        url = f"{self.BASE_URL}/models/{self.chat_model}:generateContent"
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        try:
            response = self._post(url, payload)
            response.raise_for_status()
            data = response.json()
            candidates = data.get("candidates") or []
            parts = candidates[0]["content"]["parts"]
            return "".join(part.get("text", "") for part in parts).strip()
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"LLM provider request failed: {type(exc).__name__}",
            ) from exc
        except (KeyError, IndexError, TypeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unexpected response format from LLM provider",
            ) from exc

    def embed(self, text: str) -> list[float]:
        self._require_key()
        url = f"{self.BASE_URL}/models/{self.embedding_model}:embedContent"
        payload = {
            "model": f"models/{self.embedding_model}",
            "content": {"parts": [{"text": text}]},
            "outputDimensionality": EMBEDDING_DIM,
        }
        try:
            response = self._post(url, payload)
            response.raise_for_status()
            data = response.json()
            values = data["embedding"]["values"]
            return [float(v) for v in values[:EMBEDDING_DIM]]
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Embedding provider request failed: {type(exc).__name__}",
            ) from exc
        except (KeyError, TypeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unexpected embedding response format from LLM provider",
            ) from exc


def deterministic_hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """Deterministic local fallback embedding vector (used only when explicitly selected/mocked)."""
    vec = [0.0] * dim
    tokens = text.lower().split()
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def get_llm_service() -> LLMService:
    """Return the configured LLMService implementation (easy to swap or override in tests)."""
    provider = settings.LLM_PROVIDER.strip().lower()
    if provider == "gemini":
        return GeminiLLMService()
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Unsupported LLM_PROVIDER: {settings.LLM_PROVIDER}",
    )
