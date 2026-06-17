"""
Match agent — scores how well a candidate's CV fits a job.
This is what turns the system from spray-and-pray into a targeted engine:
Autopilot only applies to jobs above a confidence threshold.
"""
import json

from agents.adk_agents import run_agent_prompt, _strip_fences

_MATCH_INSTRUCTION = """You are a senior technical recruiter evaluating fit between a candidate and a role.

Score honestly and critically — a high score must be earned. Return ONLY a valid JSON object:
{
  "score": 0-100,
  "verdict": "strong" | "good" | "fair" | "weak",
  "one_liner": "one punchy sentence on why this is or isn't a fit",
  "strengths": ["specific overlap 1", "specific overlap 2", "specific overlap 3"],
  "gaps": ["missing requirement 1", "missing requirement 2"],
  "missing_skills": ["skill the job wants that the CV lacks"]
}

Scoring guide:
- 85-100 strong: candidate clearly exceeds the core requirements
- 70-84 good: solid fit, meets most requirements
- 50-69 fair: partial fit, some real gaps
- 0-49 weak: not a realistic match

Judge on real evidence in the CV (skills, years, seniority, domain). Do not be generous.
Return ONLY the JSON object. No markdown fences, no explanation."""


async def score_match(profile_structured: dict, job: dict) -> dict:
    prompt = f"""CANDIDATE CV (structured):
{json.dumps(profile_structured, indent=2)}

JOB:
Title: {job.get('title')}
Company: {job.get('company')}
Location: {job.get('location')}
Description: {job.get('description', '')[:4000]}
Requirements: {job.get('requirements', '') or ''}"""

    try:
        result = await run_agent_prompt(_MATCH_INSTRUCTION, prompt)
        data = json.loads(_strip_fences(result))
        score = int(data.get("score", 0))
        data["score"] = max(0, min(100, score))
        return data
    except Exception as e:
        return {
            "score": 0,
            "verdict": "weak",
            "one_liner": f"Could not score this role ({e}).",
            "strengths": [],
            "gaps": [],
            "missing_skills": [],
        }
