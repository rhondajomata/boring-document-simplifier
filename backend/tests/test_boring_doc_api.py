"""Backend tests for Boring Document Simplifier."""
import os
import io
import time
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL")
            or "https://legal-made-easy.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

SAMPLE = (
    "GYM MEMBERSHIP AGREEMENT. This Agreement automatically renews monthly "
    "unless cancelled with 60 days written notice. Early termination fee $250. "
    "Member indemnifies gym from liability including injury. Initial term 12 months. "
    "Monthly dues $89."
)

state = {}


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# Health
def test_health(s):
    r = s.get(f"{API}/", timeout=15)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j.get("status") == "ok"
    assert "app" in j


# Paste -> analyze
def test_paste_creates_ready_document(s):
    payload = {"name": "TEST_gym_contract.txt", "text": SAMPLE, "source": "paste"}
    r = s.post(f"{API}/documents/paste", json=payload, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "ready", f"Status not ready: {d}"
    assert d["source"] == "paste"
    assert d["char_count"] == len(SAMPLE)
    assert d["name"] == "TEST_gym_contract.txt"
    a = d.get("analysis")
    assert a, "Missing analysis"
    assert isinstance(a["hook"], str) and len(a["hook"]) > 0
    assert len(a["summary_sections"]) == 3
    titles = [sec["title"] for sec in a["summary_sections"]]
    # The spec asks for Key Takeaways / Financial Commitments / Deadlines
    assert any("Key Takeaways" in t for t in titles)
    assert any("Financial" in t for t in titles)
    assert any("Deadline" in t for t in titles)
    assert isinstance(a["red_flags"], list) and len(a["red_flags"]) >= 1
    assert isinstance(a["critical_dates"], list)
    state["doc_id"] = d["id"]


# List excludes original_text/_id
def test_list_documents_no_sensitive_fields(s):
    r = s.get(f"{API}/documents", timeout=15)
    assert r.status_code == 200, r.text
    docs = r.json()
    assert isinstance(docs, list)
    ids = [d["id"] for d in docs]
    assert state["doc_id"] in ids
    for d in docs:
        assert "original_text" not in d
        assert "_id" not in d
        assert "analysis" not in d


# Get full doc
def test_get_document_full(s):
    r = s.get(f"{API}/documents/{state['doc_id']}", timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["id"] == state["doc_id"]
    assert d["original_text"].startswith("GYM MEMBERSHIP")
    assert d["analysis"] is not None


# Chat
def test_chat_post_and_get(s):
    r = s.post(f"{API}/chat/{state['doc_id']}",
               json={"message": "Can I cancel early?"}, timeout=90)
    assert r.status_code == 200, r.text
    m = r.json()
    assert m["role"] == "assistant"
    assert m["document_id"] == state["doc_id"]
    assert len(m["content"]) > 10

    r2 = s.get(f"{API}/chat/{state['doc_id']}", timeout=15)
    assert r2.status_code == 200
    msgs = r2.json()
    roles = [x["role"] for x in msgs]
    assert "user" in roles and "assistant" in roles
    assert len(msgs) >= 2


# Reminders
def test_reminders(s):
    r = s.get(f"{API}/reminders", timeout=15)
    assert r.status_code == 200, r.text
    j = r.json()
    assert "reminders" in j
    assert isinstance(j["reminders"], list)


# Upload .txt
def test_upload_txt(s):
    files = {"file": ("TEST_upload.txt", io.BytesIO(SAMPLE.encode()), "text/plain")}
    r = requests.post(f"{API}/documents/upload", files=files, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] in ("ready", "failed"), d
    assert d["source"] == "upload"
    if d["status"] == "ready":
        assert d["analysis"] is not None
    state["upload_id"] = d["id"]


# Delete removes doc + chat
def test_delete_document(s):
    r = s.delete(f"{API}/documents/{state['doc_id']}", timeout=15)
    assert r.status_code == 200

    g = s.get(f"{API}/documents/{state['doc_id']}", timeout=15)
    assert g.status_code == 404

    c = s.get(f"{API}/chat/{state['doc_id']}", timeout=15)
    assert c.status_code == 200
    assert c.json() == []

    # Cleanup upload doc too
    if state.get("upload_id"):
        s.delete(f"{API}/documents/{state['upload_id']}", timeout=15)
