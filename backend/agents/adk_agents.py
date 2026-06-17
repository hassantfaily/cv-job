"""
ADK-style agent runner backed by LiteLLM + OpenAI.
Same interface as the google-adk version but without the Vertex AI dependency chain.
"""
import litellm
from config import settings


async def run_agent_prompt(instruction: str, prompt: str) -> str:
    """Run a prompt through OpenAI via LiteLLM and return the text response."""
    response = await litellm.acompletion(
        model=f"openai/{settings.OPENAI_MODEL}",
        messages=[
            {"role": "system", "content": instruction},
            {"role": "user", "content": prompt},
        ],
        response_format={"type": "json_object"},
    )
    return response.choices[0].message.content or ""


def _strip_fences(text: str) -> str:
    """Remove markdown code fences if the model wraps its output."""
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:-1] if lines[-1].strip() == "```" else lines[1:]
        text = "\n".join(inner).strip()
    return text
