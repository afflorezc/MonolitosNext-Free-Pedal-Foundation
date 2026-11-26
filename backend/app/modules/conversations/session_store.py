from __future__ import annotations

import threading
import time


class SessionStore:
    def __init__(self, max_messages: int = 20, ttl_seconds: int = 3600):
        self.max_messages = max(2, max_messages)
        self.ttl_seconds = ttl_seconds
        self._sessions: dict[str, dict] = {}
        self._lock = threading.Lock()

    def get_history(self, conversation_id: str) -> list[dict]:
        with self._lock:
            self._purge_locked()
            entry = self._get_or_create_locked(conversation_id)
            return [dict(message) for message in entry["messages"]]

    def set_history(self, conversation_id: str, messages: list[dict]) -> None:
        with self._lock:
            self._purge_locked()
            entry = self._get_or_create_locked(conversation_id)
            entry["messages"] = self._trim([dict(message) for message in messages])
            entry["updated_at"] = time.time()

    def append(self, conversation_id: str, role: str, content: str) -> None:
        with self._lock:
            self._purge_locked()
            entry = self._get_or_create_locked(conversation_id)
            entry["messages"].append({"role": role, "content": content})
            entry["messages"] = self._trim(entry["messages"])
            entry["updated_at"] = time.time()

    def delete(self, conversation_id: str) -> bool:
        with self._lock:
            return self._sessions.pop(conversation_id, None) is not None

    def _get_or_create_locked(self, conversation_id: str) -> dict:
        entry = self._sessions.get(conversation_id)
        if entry is None:
            entry = {"messages": [], "updated_at": time.time()}
            self._sessions[conversation_id] = entry
        return entry

    def _purge_locked(self) -> None:
        now = time.time()
        expired = [
            conversation_id
            for conversation_id, entry in self._sessions.items()
            if now - entry["updated_at"] > self.ttl_seconds
        ]
        for conversation_id in expired:
            self._sessions.pop(conversation_id, None)

    def _trim(self, messages: list[dict]) -> list[dict]:
        if len(messages) <= self.max_messages:
            return messages
        return messages[-self.max_messages :]
