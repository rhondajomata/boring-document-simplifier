"""Boring Document Simplifier - Backend API."""
import os
import io
import uuid
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

import PyPDF2
import docx as docx_lib

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Boring Document Simplifier")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

LLM_MODEL = ("anthropic", "claude-sonnet-4-5-20250929")

# ---------- Models ----------

class RedFlag(BaseModel):
    title: str
    category: str  # auto_renewal | cancellation_penalty | liability_exclusion | other
    severity: Literal["high", "medium", "standard"]
    quote: str = ""
    why_it_matters: str

class CriticalDate(BaseModel):
    label: str
    date_text: str
    relative_days: Optional[int] = None
    detail: str = ""

class SummarySection(BaseModel):
    title: str
    bullets: List[str]

class DocumentAnalysis(BaseModel):
    hook: str
    summary_sections: List[SummarySection]
    red_flags: List[RedFlag]
    critical_dates: List[CriticalDate]
    tags: List[str] = Field(default_factory=list)

class DocumentMeta(BaseModel):
    id: str
    name: str
    status: Literal["processing", "ready", "failed"]
    created_at: str
    char_count: int
    source: Literal["upload", "scan", "paste"] = "upload"
    tags: List[str] = Field(default_factory=list)
    error: Optional[str] = None

class DocumentFull(DocumentMeta):
    original_text: str
    analysis: Optional[DocumentAnalysis] = None

class ChatMessage(BaseModel):
    id: str
    document_id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: str

class ChatRequest(BaseModel):
    message: str

class PasteUploadRequest(BaseModel):
    name: str
    text: str
    source: Literal["upload", "scan", "paste"] = "paste"


# ---------- Helpers ----------

def extract_pdf_text(data: bytes) -> str:
    reader = PyPDF2.PdfReader(io.BytesIO(data))
    pages = []
    for p in reader.pages:
        try:
            pages.append(p.extract_text() or "")
        except Exception:
            continue
    return "\n".join(pages).strip()


def extract_docx_text(data: bytes) -> str:
    doc = docx_lib.Document(io.BytesIO(data))
    return "\n".join(p.text for p in doc.paragraphs).strip()


def doc_to_meta(d: dict) -> DocumentMeta:
    return DocumentMeta(
        id=d["id"],
        name=d["name"],
        status=d["status"],
        created_at=d["created_at"],
        char_count=d.get("char_count", 0),
        source=d.get("source", "upload"),
        tags=d.get("tags", []) or [],
        error=d.get("error"),
    )


def parse_llm_json(text: str) -> dict:
    """Extract JSON from LLM response (handles ```json fences)."""
    text = text.strip()
    # Strip code fences
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```\s*$", "", text)
    # Find first { ... last }
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON object found in LLM response")
    return json.loads(text[start : end + 1])


ANALYZER_SYSTEM_PROMPT = """You are a consumer protection lawyer translating dense legal/insurance documents into plain English for everyday people (8th-grade reading level).

You will receive a contract or policy. Return ONLY a single valid JSON object (no commentary, no markdown fences) with this exact shape:

{
  "hook": "One sentence (max 25 words) telling the user the BIG IDEA of this document in plain English.",
  "summary_sections": [
    { "title": "Key Takeaways", "bullets": ["...", "..."] },
    { "title": "Financial Commitments", "bullets": ["...", "..."] },
    { "title": "Deadlines", "bullets": ["...", "..."] }
  ],
  "red_flags": [
    {
      "title": "Short clause title",
      "category": "auto_renewal | cancellation_penalty | liability_exclusion | hidden_fee | data_privacy | other",
      "severity": "high | medium | standard",
      "quote": "Brief verbatim phrase from the document (max 30 words).",
      "why_it_matters": "Plain English explanation of the real-world risk."
    }
  ],
  "critical_dates": [
    {
      "label": "Auto-renewal date",
      "date_text": "January 15, 2026 (or 'within 30 days of signing')",
      "relative_days": 30,
      "detail": "What happens on this date in plain English."
    }
  ],
  "tags": ["lease", "real-estate"]
}

Rules:
- 8th-grade reading level. NO legal jargon. Translate terms like indemnification, force majeure, liquidated damages into clear English.
- Always check specifically for: auto-renewals, cancellation penalties, liability exclusions, hidden fees, data sharing.
- If no red flags exist, return an empty array.
- If no critical dates, return an empty array.
- relative_days: estimate days from today if the date is implicit (e.g. "30 days after signing" -> 30). Use null when unknown.
- Always include all three summary_sections (use empty bullets array if a section has nothing).
- tags: 1-3 short lowercase kebab-case labels describing the document type and domain (e.g. "lease", "gym-membership", "employment", "insurance", "nda", "loan", "subscription"). Use existing common tags when possible.
- Output MUST be valid JSON only. No text before or after.
"""


async def run_analyzer(doc_text: str, session_id: str) -> DocumentAnalysis:
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"analyze-{session_id}",
        system_message=ANALYZER_SYSTEM_PROMPT,
    ).with_model(*LLM_MODEL)

    truncated = doc_text[:18000]
    user_text = f"Analyze this document and return ONLY the JSON object described:\n\n---DOCUMENT START---\n{truncated}\n---DOCUMENT END---"

    response = await chat.send_message(UserMessage(text=user_text))
    parsed = parse_llm_json(response)
    return DocumentAnalysis(**parsed)


def build_chat_system_prompt(doc: dict) -> str:
    analysis = doc.get("analysis") or {}
    return f"""You are the friendly in-app Document Assistant for the "Boring" Document Simplifier.

You help the user understand THIS SPECIFIC DOCUMENT they uploaded. Speak in plain English, 8th-grade reading level. Be concise (2-4 short paragraphs max unless asked for detail). If the answer is not contained in the document, say so honestly and suggest what to look for.

DOCUMENT NAME: {doc.get('name')}

PLAIN-ENGLISH SUMMARY (JSON):
{json.dumps(analysis, indent=2)}

ORIGINAL DOCUMENT TEXT (truncated):
\"\"\"
{doc.get('original_text', '')[:8000]}
\"\"\"

Always ground answers in this document. Never invent clauses that aren't there."""


# ---------- Routes ----------

@api.get("/")
async def root():
    return {"app": "Boring Document Simplifier", "status": "ok"}


@api.get("/documents", response_model=List[DocumentMeta])
async def list_documents(q: Optional[str] = None, tag: Optional[str] = None):
    query: dict = {}
    if tag:
        query["tags"] = tag
    if q:
        query["name"] = {"$regex": re.escape(q), "$options": "i"}
    cursor = db.documents.find(query, {"_id": 0, "original_text": 0, "analysis": 0}).sort("created_at", -1)
    docs = await cursor.to_list(200)
    return [doc_to_meta(d) for d in docs]


@api.get("/tags")
async def list_tags():
    tags = await db.documents.distinct("tags")
    return {"tags": sorted([t for t in tags if t])}


class TagsUpdate(BaseModel):
    tags: List[str]


@api.patch("/documents/{doc_id}/tags", response_model=DocumentMeta)
async def update_tags(doc_id: str, payload: TagsUpdate):
    clean = [t.strip().lower().replace(" ", "-") for t in payload.tags if t.strip()]
    res = await db.documents.update_one({"id": doc_id}, {"$set": {"tags": clean}})
    if res.matched_count == 0:
        raise HTTPException(404, "Document not found")
    d = await db.documents.find_one({"id": doc_id}, {"_id": 0, "original_text": 0, "analysis": 0})
    return doc_to_meta(d)


@api.get("/documents/{doc_id}", response_model=DocumentFull)
async def get_document(doc_id: str):
    d = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Document not found")
    return DocumentFull(**d)


@api.delete("/documents/{doc_id}")
async def delete_document(doc_id: str):
    await db.documents.delete_one({"id": doc_id})
    await db.chats.delete_many({"document_id": doc_id})
    return {"ok": True}


async def _create_and_analyze(name: str, text: str, source: str) -> DocumentFull:
    if not text.strip():
        raise HTTPException(400, "Could not extract any text from the document")

    doc_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": doc_id,
        "name": name,
        "status": "processing",
        "created_at": now,
        "char_count": len(text),
        "source": source,
        "tags": [],
        "original_text": text,
        "analysis": None,
        "error": None,
    }
    await db.documents.insert_one(doc)

    try:
        analysis = await run_analyzer(text, doc_id)
        await db.documents.update_one(
            {"id": doc_id},
            {"$set": {
                "status": "ready",
                "analysis": analysis.model_dump(),
                "tags": analysis.tags or [],
            }},
        )
        doc["status"] = "ready"
        doc["analysis"] = analysis.model_dump()
        doc["tags"] = analysis.tags or []
    except Exception as e:
        logger.exception("Analyzer failed: %s", e)
        await db.documents.update_one(
            {"id": doc_id},
            {"$set": {"status": "failed", "error": str(e)[:300]}},
        )
        doc["status"] = "failed"
        doc["error"] = str(e)[:300]
    # Strip _id (already excluded), but be safe
    doc.pop("_id", None)
    return DocumentFull(**doc)


@api.post("/documents/upload", response_model=DocumentFull)
async def upload_document(file: UploadFile = File(...)):
    data = await file.read()
    fname = file.filename or "document"
    lower = fname.lower()
    try:
        if lower.endswith(".pdf"):
            text = extract_pdf_text(data)
        elif lower.endswith(".docx"):
            text = extract_docx_text(data)
        elif lower.endswith(".txt") or lower.endswith(".md"):
            text = data.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(400, "Unsupported file type. Use PDF, DOCX or TXT.")
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Parse error")
        raise HTTPException(400, f"Failed to parse document: {e}")

    return await _create_and_analyze(fname, text, "upload")


@api.post("/documents/paste", response_model=DocumentFull)
async def paste_document(payload: PasteUploadRequest):
    return await _create_and_analyze(payload.name, payload.text, payload.source)


@api.get("/chat/{doc_id}", response_model=List[ChatMessage])
async def get_chat(doc_id: str):
    cursor = db.chats.find({"document_id": doc_id}, {"_id": 0}).sort("created_at", 1)
    msgs = await cursor.to_list(500)
    return [ChatMessage(**m) for m in msgs]


@api.delete("/chat/{doc_id}")
async def clear_chat(doc_id: str):
    await db.chats.delete_many({"document_id": doc_id})
    return {"ok": True}


@api.post("/chat/{doc_id}", response_model=ChatMessage)
async def post_chat(doc_id: str, req: ChatRequest):
    doc = await db.documents.find_one({"id": doc_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Document not found")
    if doc.get("status") != "ready":
        raise HTTPException(400, "Document is not ready for chat yet")

    history = await db.chats.find({"document_id": doc_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    system_prompt = build_chat_system_prompt(doc)

    # Inline recent turns as cheap multi-turn context
    recent = history[-6:]
    recap = ""
    if recent:
        recap = "Previous conversation:\n" + "\n".join(
            f"{m['role'].upper()}: {m['content']}" for m in recent
        ) + "\n\n"
    user_text = f"{recap}USER: {req.message}"

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"chat-{doc_id}-{uuid.uuid4().hex[:6]}",
        system_message=system_prompt,
    ).with_model(*LLM_MODEL)
    reply_text = await chat.send_message(UserMessage(text=user_text))

    now = datetime.now(timezone.utc).isoformat()
    user_msg = {
        "id": str(uuid.uuid4()),
        "document_id": doc_id,
        "role": "user",
        "content": req.message,
        "created_at": now,
    }
    assistant_msg = {
        "id": str(uuid.uuid4()),
        "document_id": doc_id,
        "role": "assistant",
        "content": reply_text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.chats.insert_many([user_msg.copy(), assistant_msg.copy()])
    # Strip ObjectId that insert_many adds
    for m in (user_msg, assistant_msg):
        m.pop("_id", None)
    return ChatMessage(**assistant_msg)


@api.get("/reminders")
async def list_reminders():
    """Mock notification schedule built from critical_dates across all docs."""
    cursor = db.documents.find(
        {"status": "ready"}, {"_id": 0, "id": 1, "name": 1, "analysis": 1}
    ).sort("created_at", -1)
    docs = await cursor.to_list(100)
    reminders = []
    for d in docs:
        analysis = d.get("analysis") or {}
        for cd in analysis.get("critical_dates", []) or []:
            rel = cd.get("relative_days")
            urgency = "low"
            if rel is not None:
                if rel <= 7:
                    urgency = "high"
                elif rel <= 30:
                    urgency = "medium"
            reminders.append({
                "document_id": d["id"],
                "document_name": d["name"],
                "label": cd.get("label", "Deadline"),
                "date_text": cd.get("date_text", ""),
                "relative_days": rel,
                "detail": cd.get("detail", ""),
                "urgency": urgency,
            })
    # Sort: closest first
    reminders.sort(key=lambda r: (r["relative_days"] is None, r["relative_days"] or 9999))
    return {"reminders": reminders}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
