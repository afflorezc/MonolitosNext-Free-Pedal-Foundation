from __future__ import annotations

import json
import logging
import time
from uuid import uuid4

from app.core.config import Settings
from app.modules.agent.ollama_client import OllamaClient
from app.modules.agent.prompts import (
    COACH_SYSTEM,
    DISCLAIMER,
    FOLLOW_UP_QUESTIONS,
    REFUSAL_ANSWER,
    REFUSAL_DISCLAIMER,
    SCOPE_SCHEMA,
    SCOPE_SYSTEM,
)
from app.modules.agent.schemas import (
    ChatMeta,
    ChatRequest,
    ChatResponse,
    ScopeCategory,
    ScopeInfo,
    TokenUsage,
    ToolCallTrace,
)
from app.modules.agent.tools import TOOL_SPECS, execute_tool
from app.modules.conversations.session_store import SessionStore

logger = logging.getLogger(__name__)


class CyclingCoachAgent:
    def __init__(self, client: OllamaClient, sessions: SessionStore, settings: Settings):
        self.client = client
        self.sessions = sessions
        self.settings = settings

    def model_available(self, models: list[str]) -> bool:
        model = self.settings.ollama_model
        return any(
            name == model or (":" not in model and name.startswith(f"{model}:"))
            for name in models
        )

    async def chat(self, request: ChatRequest) -> ChatResponse:
        started = time.perf_counter()
        conversation_id = request.conversation_id or uuid4().hex
        if request.history is not None:
            self.sessions.set_history(
                conversation_id,
                [message.model_dump() for message in request.history],
            )
        history = self.sessions.get_history(conversation_id)
        user_message = request.message.strip()
        scope, usage = await self._classify_scope(history, user_message)

        if not scope.in_scope:
            answer = REFUSAL_ANSWER
            self.sessions.append(conversation_id, "user", user_message)
            self.sessions.append(conversation_id, "assistant", answer)
            elapsed = round(time.perf_counter() - started, 2)
            return ChatResponse(
                conversation_id=conversation_id,
                scope=scope,
                answer=answer,
                follow_up_questions=[],
                disclaimer=REFUSAL_DISCLAIMER,
                tools_used=[],
                meta=ChatMeta(
                    model=self.settings.ollama_model,
                    elapsed_seconds=elapsed,
                    tool_iterations=0,
                    usage=_to_token_usage(usage),
                ),
            )

        messages: list[dict] = [{"role": "system", "content": COACH_SYSTEM}]
        if request.ftp_watts is not None:
            messages.append(
                {
                    "role": "system",
                    "content": (
                        f"Dato del ciclista: su FTP es {request.ftp_watts} W. "
                        "Úsalo como referencia cuando sea relevante."
                    ),
                }
            )
        messages.extend(history)
        messages.append({"role": "user", "content": user_message})

        answer, tools_used, iterations, answer_usage = await self._run_tool_loop(messages)
        _merge_usage(usage, answer_usage)

        self.sessions.append(conversation_id, "user", user_message)
        self.sessions.append(conversation_id, "assistant", answer)
        elapsed = round(time.perf_counter() - started, 2)
        return ChatResponse(
            conversation_id=conversation_id,
            scope=scope,
            answer=answer,
            follow_up_questions=FOLLOW_UP_QUESTIONS.get(scope.category, [])[:3],
            disclaimer=DISCLAIMER,
            tools_used=tools_used,
            meta=ChatMeta(
                model=self.settings.ollama_model,
                elapsed_seconds=elapsed,
                tool_iterations=iterations,
                usage=_to_token_usage(usage),
            ),
        )

    async def _classify_scope(
        self,
        history: list[dict],
        user_message: str,
    ) -> tuple[ScopeInfo, dict[str, int]]:
        if not self.settings.scope_check:
            return (
                ScopeInfo(
                    in_scope=True,
                    category=ScopeCategory.entrenamiento,
                    confidence=1.0,
                ),
                {},
            )
        messages = [{"role": "system", "content": SCOPE_SYSTEM}]
        messages.extend(history[-2:])
        messages.append({"role": "user", "content": user_message})
        raw, usage = await self.client.chat_json(
            messages,
            schema=SCOPE_SCHEMA,
            think=False,
            options={"temperature": 0.0, "num_predict": 120},
        )
        in_scope = bool(raw.get("in_scope"))
        confidence = _clamp_confidence(raw.get("confidence"))
        if not in_scope:
            return (
                ScopeInfo(
                    in_scope=False,
                    category=ScopeCategory.fuera_de_alcance,
                    confidence=confidence,
                ),
                usage,
            )
        try:
            category = ScopeCategory(str(raw.get("category", "entrenamiento")).strip().lower())
        except ValueError:
            category = ScopeCategory.entrenamiento
        if category == ScopeCategory.fuera_de_alcance:
            return (
                ScopeInfo(
                    in_scope=False,
                    category=ScopeCategory.fuera_de_alcance,
                    confidence=confidence,
                ),
                usage,
            )
        return ScopeInfo(in_scope=True, category=category, confidence=confidence), usage

    async def _run_tool_loop(
        self,
        messages: list[dict],
    ) -> tuple[str, list[ToolCallTrace], int, dict[str, int]]:
        tools_used: list[ToolCallTrace] = []
        iterations = 0
        answer = ""
        usage: dict[str, int] = {}

        for step in range(self.settings.max_tool_iterations + 1):
            message, step_usage = await self.client.chat(
                messages,
                tools=TOOL_SPECS,
                options={"temperature": self.settings.ollama_temperature},
            )
            _merge_usage(usage, step_usage)
            tool_calls = message.get("tool_calls") or []
            if tool_calls:
                if step >= self.settings.max_tool_iterations:
                    break
                iterations += 1
                messages.append(
                    {
                        "role": "assistant",
                        "content": "",
                        "tool_calls": tool_calls,
                    }
                )
                for call in tool_calls:
                    function = call.get("function") or {}
                    name = str(function.get("name") or "")
                    arguments = function.get("arguments") or {}
                    if isinstance(arguments, str):
                        try:
                            arguments = json.loads(arguments)
                        except json.JSONDecodeError:
                            arguments = {}
                    if not isinstance(arguments, dict):
                        arguments = {}
                    result = execute_tool(name, arguments)
                    tools_used.append(
                        ToolCallTrace(name=name, arguments=arguments, result=result)
                    )
                    messages.append(
                        {
                            "role": "tool",
                            "content": json.dumps(result, ensure_ascii=False),
                            "tool_name": name,
                        }
                    )
                continue
            answer = _clean_answer(message.get("content") or "")
            break

        if not answer:
            messages.append(
                {
                    "role": "user",
                    "content": (
                        "Entrega ahora tu respuesta final al ciclista usando la información "
                        "disponible y sin llamar más herramientas."
                    ),
                }
            )
            message, step_usage = await self.client.chat(
                messages,
                options={"temperature": self.settings.ollama_temperature},
            )
            _merge_usage(usage, step_usage)
            answer = _clean_answer(message.get("content") or "")

        if not answer:
            answer = (
                "No pude generar una respuesta en este momento. "
                "Intenta reformular la consulta o vuelve a intentarlo."
            )
        return answer, tools_used, iterations, usage


def _merge_usage(target: dict[str, int], source: dict[str, int]) -> None:
    for key in ("prompt_eval_count", "eval_count"):
        target[key] = int(target.get(key, 0) or 0) + int(source.get(key, 0) or 0)


def _to_token_usage(usage: dict[str, int]) -> TokenUsage:
    return TokenUsage(
        prompt_tokens=int(usage.get("prompt_eval_count", 0) or 0),
        completion_tokens=int(usage.get("eval_count", 0) or 0),
    )


def _clamp_confidence(value: object) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.5
    return min(1.0, max(0.0, number))


def _clean_answer(text: str) -> str:
    answer = text.strip()
    if "</think" in answer:
        answer = answer.rsplit("</think", 1)[-1].strip()
    return answer
