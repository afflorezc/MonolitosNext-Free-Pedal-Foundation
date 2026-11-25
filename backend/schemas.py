from __future__ import annotations

from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field


class ScopeCategory(str, Enum):
    entrenamiento = "entrenamiento"
    nutricion = "nutricion"
    terminologia = "terminologia"
    rutina = "rutina"
    recuperacion = "recuperacion"
    equipamiento = "equipamiento"
    seguridad = "seguridad"
    fuera_de_alcance = "fuera_de_alcance"


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)


class ChatRequest(BaseModel):
    message: str = Field(
        min_length=1,
        max_length=8000,
        description="Consulta actual del usuario.",
    )
    conversation_id: str | None = Field(
        default=None,
        max_length=128,
        description="Identificador devuelto por la API. Si se omite, se crea una conversación nueva.",
    )
    history: list[ChatMessage] | None = Field(
        default=None,
        description="Mensajes previos de la conversación. No incluyas el mensaje actual.",
    )
    ftp_watts: int | None = Field(
        default=None,
        ge=50,
        le=2000,
        description="FTP del ciclista en vatios, si se conoce.",
    )


class ScopeInfo(BaseModel):
    in_scope: bool
    category: ScopeCategory
    confidence: float = Field(ge=0.0, le=1.0)


class ToolCallTrace(BaseModel):
    name: str
    arguments: dict[str, Any]
    result: Any


class TokenUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0


class ChatMeta(BaseModel):
    model: str
    elapsed_seconds: float
    tool_iterations: int
    usage: TokenUsage = Field(default_factory=TokenUsage)


class ChatResponse(BaseModel):
    conversation_id: str
    scope: ScopeInfo
    answer: str
    follow_up_questions: list[str] = Field(default_factory=list)
    disclaimer: str
    tools_used: list[ToolCallTrace] = Field(default_factory=list)
    meta: ChatMeta


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    ollama_reachable: bool
    model: str
    model_available: bool


class ServiceInfo(BaseModel):
    name: str
    description: str
    model: str
    docs_url: str
    endpoints: list[str]
