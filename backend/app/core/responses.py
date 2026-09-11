"""Consistent success/error envelope helpers used across routers."""

from typing import Any


def success(data: Any = None, meta: dict | None = None) -> dict:
    payload: dict[str, Any] = {"success": True, "data": data}
    if meta is not None:
        payload["meta"] = meta
    return payload


def error(message: str, code: str = "error", details: Any = None) -> dict:
    payload: dict[str, Any] = {"success": False, "error": {"code": code, "message": message}}
    if details is not None:
        payload["error"]["details"] = details
    return payload
