from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.modules.agent.ollama_client import OllamaClient, OllamaError
from app.modules.agent.schemas import ChatRequest, ChatResponse, HealthResponse, ServiceInfo
from app.modules.agent.service import CyclingCoachAgent
from app.modules.conversations.session_store import SessionStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    client = OllamaClient(settings)
    sessions = SessionStore(
        settings.max_history_messages,
        settings.session_ttl_seconds,
    )
    app.state.agent = CyclingCoachAgent(client, sessions, settings)
    try:
        yield
    finally:
        await client.close()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "API de chat para un entrenador experto en ciclismo amateur, "
        "impulsada por Ollama y qwen3:4b."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_agent(request: Request) -> CyclingCoachAgent:
    return request.app.state.agent


@app.get("/", response_model=ServiceInfo)
async def root() -> ServiceInfo:
    return ServiceInfo(
        name=settings.app_name,
        description="Asistente experto en entrenamiento de ciclismo amateur.",
        model=settings.ollama_model,
        docs_url="/docs",
        endpoints=[
            "GET /",
            "GET /health",
            "POST /chat",
            "DELETE /conversations/{conversation_id}",
        ],
    )


@app.get("/health", response_model=HealthResponse)
async def health(agent: CyclingCoachAgent = Depends(get_agent)) -> HealthResponse:
    try:
        models = await agent.client.list_models()
    except OllamaError:
        return HealthResponse(
            status="degraded",
            ollama_reachable=False,
            model=settings.ollama_model,
            model_available=False,
        )
    available = agent.model_available(models)
    return HealthResponse(
        status="ok" if available else "degraded",
        ollama_reachable=True,
        model=settings.ollama_model,
        model_available=available,
    )


@app.post("/chat", response_model=ChatResponse)
async def chat(
    payload: ChatRequest,
    agent: CyclingCoachAgent = Depends(get_agent),
) -> ChatResponse:
    try:
        response = await agent.chat(payload)
    except OllamaError as exc:
        logger.error("Error al comunicarse con Ollama: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"No se pudo completar la consulta con Ollama: {exc}",
        ) from exc
    logger.info(
        "chat conversation=%s in_scope=%s category=%s tools=%d elapsed=%.2fs",
        response.conversation_id,
        response.scope.in_scope,
        response.scope.category.value,
        len(response.tools_used),
        response.meta.elapsed_seconds,
    )
    return response


@app.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_conversation(
    conversation_id: str,
    agent: CyclingCoachAgent = Depends(get_agent),
) -> Response:
    agent.sessions.delete(conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000)
