from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional

import httpx

from config import settings


async def call_gemini_json(
    system_prompt: str,
    user_payload: Dict[str, Any],
    ai_mode: str = "auto",
) -> Optional[Dict[str, Any]]:
    """
    Call Gemini generateContent REST API requesting structured JSON.
    Returns None when Gemini is disabled, unconfigured, or unreachable,
    so callers cleanly switch to deterministic fallback reasoning.
    """
    mode = (ai_mode or settings.ai_mode or "auto").lower()
    if mode == "fallback" or not settings.gemini_configured:
        return None

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
    )

    body = {
        "systemInstruction": {
            "parts": [{"text": system_prompt}],
        },
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": (
                            "Analyze the following structured JSON telemetry and return ONLY "
                            "valid JSON matching the requested schema:\n"
                            + json.dumps(user_payload, ensure_ascii=True)
                        )
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(url, json=body)
            if resp.status_code != 200:
                return None
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            parts = candidates[0].get("content", {}).get("parts") or []
            if not parts:
                return None
            text = parts[0].get("text", "").strip()
            if not text:
                return None
            # Strip accidental markdown fences if present
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE | re.DOTALL).strip()
            parsed = json.loads(cleaned)
            return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None
