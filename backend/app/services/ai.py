import json
import urllib.error
import urllib.request

from app.core.config import settings


class AiProviderError(RuntimeError):
    pass


def _extract_openai_text(payload: dict) -> str:
    output_text = payload.get("output_text")
    if isinstance(output_text, str) and output_text.strip():
        return output_text.strip()

    parts: list[str] = []
    for item in payload.get("output", []):
        if not isinstance(item, dict):
            continue
        for content in item.get("content", []):
            if isinstance(content, dict) and content.get("type") == "output_text":
                text = content.get("text")
                if isinstance(text, str) and text.strip():
                    parts.append(text.strip())
    return "\n".join(parts).strip()


def generate_openai_text(*, instructions: str, input_text: str) -> str:
    if not settings.openai_api_key:
        raise AiProviderError("OPENAI_API_KEY is not configured")

    body = json.dumps(
        {
            "model": settings.openai_model,
            "instructions": instructions,
            "input": input_text,
        }
    ).encode("utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/responses",
        data=body,
        headers={
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=settings.openai_timeout_seconds) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise AiProviderError(f"OpenAI request failed: {exc.code} {detail[:500]}") from exc
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise AiProviderError(f"OpenAI request failed: {exc}") from exc

    text = _extract_openai_text(payload)
    if not text:
        raise AiProviderError("OpenAI response did not include output text")
    return text


def generate_ai_text(*, instructions: str, input_text: str, fallback_text: str) -> tuple[str, str]:
    if settings.ai_provider != "openai":
        return fallback_text, "mock"
    try:
        return generate_openai_text(instructions=instructions, input_text=input_text), "openai"
    except AiProviderError:
        if settings.environment == "production":
            raise
        return fallback_text, "mock_fallback"
