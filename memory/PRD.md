# "Boring" Document Simplifier — PRD

## Overview
AI-powered React Native (Expo) mobile app that turns dense legal/insurance contracts into 8th-grade plain-English summaries, flags hidden risks ("red flags"), and lets users chat about their document. Dark theme. No auth (single local user MVP).

## Stack
- **Frontend**: Expo SDK 54, expo-router (file-based), TypeScript, expo-document-picker, @expo/vector-icons (Feather), expo-haptics.
- **Backend**: FastAPI + Motor (MongoDB).
- **Parsing**: PyPDF2 for PDF, python-docx for DOCX, plain text supported.
- **AI**: Anthropic Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) via `emergentintegrations` LlmChat using the Emergent Universal LLM Key.

## Backend endpoints (all prefixed `/api`)
- `GET /` health
- `GET /documents?q=&tag=` list metadata (server-side name search + tag filter)
- `GET /tags` distinct tag union across all docs
- `PATCH /documents/{id}/tags` `{tags:[]}` manually set tags
- `POST /documents/upload` multipart PDF/DOCX/TXT → parses + analyzes
- `POST /documents/paste` JSON `{name,text,source}` → analyzes raw text (used by mock camera & paste)
- `GET /documents/{id}` full document + analysis
- `DELETE /documents/{id}` deletes doc + chat history
- `GET /chat/{id}` history
- `POST /chat/{id}` `{message}` → assistant reply (uses doc analysis JSON + truncated original as system context, with rolling recent-history recap)
- `DELETE /chat/{id}` clear history
- `GET /reminders` mock notification schedule built from critical_dates across all docs, urgency derived from `relative_days`

## Mongo collections
- `documents`: `{ id, name, status (processing|ready|failed), created_at, char_count, source, tags: string[], original_text, analysis, error }`
- `chats`: `{ id, document_id, role, content, created_at }`

## Analyzer output shape
```
{ hook, summary_sections: [{title,bullets[]}*3], red_flags: [{title,category,severity,quote,why_it_matters}], critical_dates: [{label,date_text,relative_days,detail}], tags: ["lease","nda",...] }
```
Severities: `high | medium | standard`. Categories include `auto_renewal | cancellation_penalty | liability_exclusion | hidden_fee | data_privacy | other`.

## Screens (4-tab bottom nav)
1. **Dashboard** — Upload PDF + Mock Camera Scan cards, Paste-text modal, Recent docs list with color-coded status badges (Processing amber, Ready emerald, Failed red).
2. **Split Viewer** — Tabs `Original` (white paper card) / `Plain English` (hook + accordions: Key Takeaways, Financial Commitments, Deadlines).
3. **Red Flags** — Cards sorted by severity with left-border color, expandable "Why this matters". Bottom section shows mock reminder schedule for selected doc.
4. **Chat** — Bubble UI, quick-question chips row above input (horizontal scroll), grounded answers via Claude using analysis JSON.

## Design tokens
Bg `#0F172A`, surface `#1E293B`, brand `#10B981`, warning `#F59E0B`, danger `#EF4444`, paper `#F8FAFC`.

## Notifications
Mock in-app reminders schedule rendered in Red Flags tab using `relative_days` (<=7 high, <=30 medium, else low). No native push.
