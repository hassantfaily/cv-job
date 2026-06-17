import json
import pdfplumber
from agents.adk_agents import run_agent_prompt, _strip_fences

_CV_INSTRUCTION = """You are a CV parser. Extract all information from the provided CV text and return ONLY a valid JSON object.

Use this exact structure:
{
  "name": "Full Name",
  "first_name": "First",
  "last_name": "Last",
  "email": "email@example.com",
  "phone": "phone number",
  "location": "city, country",
  "linkedin": "url or null",
  "github": "url or null",
  "website": "url or null",
  "summary": "professional summary paragraph",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "title": "Job Title",
      "company": "Company Name",
      "location": "City, Country",
      "start_date": "Month Year",
      "end_date": "Month Year or Present",
      "description": "role description",
      "achievements": ["achievement 1", "achievement 2"]
    }
  ],
  "education": [
    {
      "degree": "Degree Name",
      "institution": "School Name",
      "location": "City, Country",
      "start_date": "Year",
      "end_date": "Year",
      "gpa": "GPA or null",
      "relevant_courses": []
    }
  ],
  "certifications": ["cert 1"],
  "languages": [{"language": "English", "level": "Native"}],
  "projects": [
    {
      "name": "Project Name",
      "description": "what it does",
      "technologies": ["tech1"],
      "url": "url or null"
    }
  ]
}

Return ONLY the JSON object. No markdown fences, no explanation."""


def extract_text_from_pdf(file_path: str) -> str:
    text = ""
    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            text += page.extract_text() or ""
    return text


async def parse_cv(file_path: str) -> dict:
    raw_text = extract_text_from_pdf(file_path)
    result = await run_agent_prompt(_CV_INSTRUCTION, f"Parse this CV:\n\n{raw_text}")
    structured = json.loads(_strip_fences(result))
    return {"raw_text": raw_text, "structured": structured}
