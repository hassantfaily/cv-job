import json
import os
import uuid
from datetime import datetime

from agents.adk_agents import run_agent_prompt, _strip_fences
from config import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

# Brand palette shared across generated documents
INK = colors.HexColor("#0f172a")      # near-black slate
ACCENT = colors.HexColor("#4f46e5")   # indigo
MUTED = colors.HexColor("#64748b")    # slate-500
HAIR = colors.HexColor("#e2e8f0")     # slate-200

_CUSTOMIZER_INSTRUCTION = """You are a professional CV writer and career coach. Tailor the candidate's profile for a specific job.

Return ONLY a valid JSON object with this structure:
{
  "custom_summary": "rewritten summary targeting this role",
  "relevant_skills": ["skill1", "skill2"],
  "experience_highlights": [
    {
      "title": "Job Title",
      "company": "Company",
      "start_date": "date",
      "end_date": "date",
      "achievements": ["tailored bullet 1", "tailored bullet 2"]
    }
  ],
  "cover_letter": "full cover letter text with \\n for newlines",
  "email_subject": "Application for [Job Title] – [Candidate Name]",
  "email_body": "professional email body (2-3 sentences)"
}

Cover letter rules:
- Open with genuine enthusiasm (NOT "I am writing to apply")
- Show you understand the company and role
- Link 2-3 specific achievements to the job requirements
- End with a confident call to action
- Sound 100% human — no AI tells, no generic phrases
- Use the candidate's real name and real experience
- DO NOT mention AI, automation, or that this was generated

Return ONLY the JSON object. No markdown fences, no explanation."""


async def customize_for_job(profile: dict, job: dict) -> dict:
    structured = profile.get("structured", {})
    prompt = f"""Tailor this candidate's profile for the job below.

CANDIDATE PROFILE:
{json.dumps(structured, indent=2)}

JOB DETAILS:
Title: {job.get('title')}
Company: {job.get('company')}
Location: {job.get('location')}
Description: {job.get('description', '')}
Requirements: {job.get('requirements', '')}"""

    result = await run_agent_prompt(_CUSTOMIZER_INSTRUCTION, prompt)
    return json.loads(_strip_fences(result))


def _get_user_info(structured: dict) -> dict:
    name = structured.get("name", "")
    first = structured.get("first_name") or (name.split()[0] if name else "")
    last = structured.get("last_name") or (" ".join(name.split()[1:]) if name and len(name.split()) > 1 else "")
    return {
        "name": name,
        "first_name": first,
        "last_name": last,
        "email": structured.get("email", settings.EMAIL_ADDRESS),
        "phone": structured.get("phone", ""),
        "location": structured.get("location", ""),
        "linkedin": structured.get("linkedin", ""),
        "github": structured.get("github", ""),
        "website": structured.get("website", ""),
    }


def _section(title: str):
    """An accent-coloured section header with a hairline rule beneath it."""
    section_style = ParagraphStyle(
        "section", fontSize=10.5, fontName="Helvetica-Bold", textColor=ACCENT,
        spaceBefore=13, spaceAfter=3,
    )
    return [
        Paragraph(title.upper(), section_style),
        HRFlowable(width="100%", thickness=0.6, color=HAIR, spaceAfter=5),
    ]


def generate_cv_pdf(profile: dict, customization: dict, output_dir: str = "/app/generated") -> str:
    os.makedirs(output_dir, exist_ok=True)
    filepath = os.path.join(output_dir, f"cv_{uuid.uuid4().hex[:8]}.pdf")

    structured = profile.get("structured", {})
    user = _get_user_info(structured)

    doc = SimpleDocTemplate(filepath, pagesize=A4,
                            rightMargin=1.9*cm, leftMargin=1.9*cm,
                            topMargin=1.6*cm, bottomMargin=1.6*cm,
                            title=f"{user['name']} — CV")

    name_style = ParagraphStyle("name", fontSize=23, fontName="Helvetica-Bold",
                                 textColor=INK, spaceAfter=2, leading=26)
    role_style = ParagraphStyle("role", fontSize=11, fontName="Helvetica",
                                 textColor=ACCENT, spaceAfter=6)
    contact_style = ParagraphStyle("contact", fontSize=8.8, fontName="Helvetica",
                                    textColor=MUTED, spaceAfter=2)
    body_style = ParagraphStyle("body", fontSize=9.5, fontName="Helvetica", leading=14,
                                 spaceAfter=4, textColor=INK, alignment=TA_JUSTIFY)
    bullet_style = ParagraphStyle("bullet", fontSize=9.5, fontName="Helvetica", leading=13.5,
                                   leftIndent=11, bulletIndent=2, spaceAfter=2, textColor=INK)
    job_title_style = ParagraphStyle("job_title", fontSize=10.3, fontName="Helvetica-Bold",
                                      spaceAfter=0, textColor=INK)
    job_meta_style = ParagraphStyle("job_meta", fontSize=8.8, fontName="Helvetica",
                                     textColor=MUTED, spaceAfter=4)

    # Header role: most-recent job title, else first line of summary
    experience = customization.get("experience_highlights") or structured.get("experience", [])
    role = experience[0].get("title", "") if experience else ""

    contacts = " &nbsp;•&nbsp; ".join(filter(None, [
        user["email"], user["phone"], user["location"], user["linkedin"], user["github"],
    ]))

    story = [Paragraph(user["name"], name_style)]
    if role:
        story.append(Paragraph(role, role_style))
    story.append(Paragraph(contacts, contact_style))
    story.append(Spacer(1, 4))
    story.append(HRFlowable(width="100%", thickness=2, color=ACCENT))

    summary = customization.get("custom_summary") or structured.get("summary", "")
    if summary:
        story += _section("Professional Summary")
        story.append(Paragraph(summary, body_style))

    skills = customization.get("relevant_skills") or structured.get("skills", [])
    if skills:
        story += _section("Core Skills")
        chip = ParagraphStyle("chip", fontSize=8.6, fontName="Helvetica-Bold",
                              textColor=colors.HexColor("#3730a3"), alignment=TA_CENTER, leading=11)
        cells = [Paragraph(s, chip) for s in skills]
        cols = 4
        rows = [cells[i:i + cols] for i in range(0, len(cells), cols)]
        if rows and len(rows[-1]) < cols:
            rows[-1] += [Paragraph("", chip)] * (cols - len(rows[-1]))
        if rows:
            t = Table(rows, colWidths=[doc.width / cols] * cols)
            t.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#eef2ff")),
                ("BOX", (0, 0), (-1, -1), 0, colors.white),
                ("INNERGRID", (0, 0), (-1, -1), 3, colors.white),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]))
            story.append(t)

    if experience:
        story += _section("Experience")
        for exp in experience:
            block = [
                Paragraph(f"{exp.get('title', '')}  <font color='#64748b'>·  {exp.get('company', '')}</font>",
                          job_title_style),
                Paragraph(f"{exp.get('start_date', '')} – {exp.get('end_date', '')}", job_meta_style),
            ]
            for b in exp.get("achievements", []):
                block.append(Paragraph(b, bullet_style, bulletText="•"))
            block.append(Spacer(1, 5))
            story.append(KeepTogether(block))

    education = structured.get("education", [])
    if education:
        story += _section("Education")
        for edu in education:
            story.append(Paragraph(
                f"{edu.get('degree', '')}  <font color='#64748b'>·  {edu.get('institution', '')}</font>",
                job_title_style))
            meta = f"{edu.get('start_date', '')} – {edu.get('end_date', '')}"
            if edu.get("gpa"):
                meta += f"  |  GPA: {edu['gpa']}"
            story.append(Paragraph(meta, job_meta_style))

    languages = structured.get("languages", [])
    if languages:
        story += _section("Languages")
        story.append(Paragraph(
            " &nbsp;•&nbsp; ".join([f"{l.get('language', '')} ({l.get('level', '')})" for l in languages]),
            body_style))

    doc.build(story)
    return filepath


def generate_cover_letter_pdf(cover_letter_text: str, profile: dict,
                               job: dict, output_dir: str = "/app/generated") -> str:
    os.makedirs(output_dir, exist_ok=True)
    filepath = os.path.join(output_dir, f"cl_{uuid.uuid4().hex[:8]}.pdf")

    structured = profile.get("structured", {})
    user = _get_user_info(structured)

    doc = SimpleDocTemplate(filepath, pagesize=A4,
                            rightMargin=2.4*cm, leftMargin=2.4*cm,
                            topMargin=2.0*cm, bottomMargin=2.0*cm,
                            title=f"{user['name']} — Motivational Letter")

    name_style = ParagraphStyle("name", fontSize=17, fontName="Helvetica-Bold",
                                 textColor=INK, spaceAfter=1)
    meta_style = ParagraphStyle("meta", fontSize=8.8, fontName="Helvetica",
                                 textColor=MUTED, spaceAfter=2)
    date_style = ParagraphStyle("date", fontSize=9.5, fontName="Helvetica",
                                 textColor=MUTED, spaceAfter=14)
    addr_style = ParagraphStyle("addr", fontSize=10, fontName="Helvetica-Bold",
                                 textColor=INK, leading=14, spaceAfter=14)
    body_style = ParagraphStyle("body", fontSize=10.5, fontName="Helvetica", leading=16.5,
                                 spaceAfter=11, textColor=INK, alignment=TA_JUSTIFY)
    sign_style = ParagraphStyle("sign", fontSize=10.5, fontName="Helvetica", leading=15,
                                 textColor=INK)

    contacts = " &nbsp;•&nbsp; ".join(filter(None, [user["email"], user["phone"],
                                                     user["location"], user["linkedin"]]))
    story = [
        Paragraph(user["name"], name_style),
        Paragraph(contacts, meta_style),
        Spacer(1, 6),
        HRFlowable(width="100%", thickness=2, color=ACCENT, spaceAfter=16),
        Paragraph(datetime.now().strftime("%B %d, %Y"), date_style),
        Paragraph(f"Hiring Team<br/>{job.get('company', '')}", addr_style),
    ]

    for paragraph in cover_letter_text.split("\n"):
        if paragraph.strip():
            story.append(Paragraph(paragraph.strip(), body_style))

    story.append(Spacer(1, 16))
    story.append(Paragraph("Sincerely,", sign_style))
    story.append(Spacer(1, 2))
    story.append(Paragraph(f"<b>{user['name']}</b>", sign_style))

    doc.build(story)
    return filepath
