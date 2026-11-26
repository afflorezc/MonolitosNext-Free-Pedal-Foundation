from __future__ import annotations

import json
import logging
from typing import Any

import httpx

from app.core.config import Settings

logger = logging.getLogger(__name__)


class OllamaError(RuntimeError):
    pass


class OllamaClient:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._client = httpx.AsyncClient(
            base_url=settings.ollama_base_url.rstrip("/"),
            timeout=httpx.Timeout(settings.ollama_timeout, connect=10.0),
        )

    async def close(self) -> None:
        await self._client.aclose()

    async def chat(
        self,
        messages: list[dict],
        *,
        tools: list[dict] | None = None,
        schema: dict | None = None,
        think: bool | None = None,
        options: dict | None = None,
    ) -> tuple[dict, dict[str, int]]:
        options_payload: dict[str, Any] = {
            "temperature": self.settings.ollama_temperature,
            "num_predict": self.settings.ollama_num_predict,
            "num_ctx": self.settings.ollama_num_ctx,
        }
        if options:
            options_payload.update(options)
        payload: dict[str, Any] = {
            "model": self.settings.ollama_model,
            "messages": messages,
            "stream": False,
            "think": self.settings.ollama_think if think is None else think,
            "keep_alive": self.settings.ollama_keep_alive,
            "options": options_payload,
        }
        if tools:
            payload["tools"] = tools
        if schema:
            payload["format"] = schema
        try:
            response = await self._client.post("/api/chat", json=payload)
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            detail = exc.response.text[:500]
            raise OllamaError(f"Ollama respondió con estado {exc.response.status_code}: {detail}") from exc
        except httpx.HTTPError as exc:
            raise OllamaError(f"No se pudo conectar con Ollama: {exc}") from exc
        try:
            data = response.json()
        except ValueError as exc:
            raise OllamaError("Ollama devolvió una respuesta no válida.") from exc
        message = data.get("message")
        if not isinstance(message, dict):
            raise OllamaError("La respuesta de Ollama no contiene un mensaje válido.")
        usage = {
            "prompt_eval_count": int(data.get("prompt_eval_count", 0) or 0),
            "eval_count": int(data.get("eval_count", 0) or 0),
        }
        return message, usage

    async def chat_json(
        self,
        messages: list[dict],
        *,
        schema: dict,
        think: bool | None = None,
        options: dict | None = None,
    ) -> tuple[dict, dict[str, int]]:
        last_content = ""
        for _ in range(2):
            message, usage = await self.chat(messages, schema=schema, think=think, options=options)
            last_content = message.get("content") or ""
            parsed = _extract_json(last_content)
            if parsed is not None:
                return parsed, usage
            logger.warning("El modelo devolvió un JSON inválido, reintentando.")
        raise OllamaError(f"El modelo no devolvió un JSON válido: {last_content[:300]}")

    async def list_models(self) -> list[str]:
        try:
            response = await self._client.get("/api/tags")
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPError as exc:
            raise OllamaError(f"No se pudo consultar Ollama: {exc}") from exc
        except ValueError as exc:
            raise OllamaError("Ollama devolvió una lista de modelos no válida.") from exc
        return [str(model.get("name", "")) for model in data.get("models", [])]


def _extract_json(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    if "</think" in cleaned:
        cleaned = cleaned.rsplit("</think", 1)[-1].strip()
    if not cleaned:
        return None
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").strip()
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()
    try:
        value = json.loads(cleaned)
        return value if isinstance(value, dict) else None
    except json.JSONDecodeError:
        pass
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        value = json.loads(cleaned[start : end + 1])
        return value if isinstance(value, dict) else None
    except json.JSONDecodeError:
        return None
