const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL;
const BASE = `${BACKEND}/api`;

export type DocStatus = "processing" | "ready" | "failed";

export interface DocumentMeta {
  id: string;
  name: string;
  status: DocStatus;
  created_at: string;
  char_count: number;
  source: "upload" | "scan" | "paste";
  tags: string[];
  error?: string | null;
}

export interface RedFlag {
  title: string;
  category: string;
  severity: "high" | "medium" | "standard";
  quote: string;
  why_it_matters: string;
}

export interface CriticalDate {
  label: string;
  date_text: string;
  relative_days: number | null;
  detail: string;
}

export interface SummarySection {
  title: string;
  bullets: string[];
}

export interface DocumentAnalysis {
  hook: string;
  summary_sections: SummarySection[];
  red_flags: RedFlag[];
  critical_dates: CriticalDate[];
}

export interface DocumentFull extends DocumentMeta {
  original_text: string;
  analysis?: DocumentAnalysis | null;
}

export interface ChatMessage {
  id: string;
  document_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface Reminder {
  document_id: string;
  document_name: string;
  label: string;
  date_text: string;
  relative_days: number | null;
  detail: string;
  urgency: "high" | "medium" | "low";
}

async function jsonOrThrow(res: Response) {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  listDocuments: (q?: string, tag?: string): Promise<DocumentMeta[]> => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (tag) params.set("tag", tag);
    const qs = params.toString();
    return fetch(`${BASE}/documents${qs ? `?${qs}` : ""}`).then(jsonOrThrow);
  },

  listTags: (): Promise<{ tags: string[] }> =>
    fetch(`${BASE}/tags`).then(jsonOrThrow),

  updateTags: (id: string, tags: string[]): Promise<DocumentMeta> =>
    fetch(`${BASE}/documents/${id}/tags`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags }),
    }).then(jsonOrThrow),

  getDocument: (id: string): Promise<DocumentFull> =>
    fetch(`${BASE}/documents/${id}`).then(jsonOrThrow),

  deleteDocument: (id: string): Promise<{ ok: boolean }> =>
    fetch(`${BASE}/documents/${id}`, { method: "DELETE" }).then(jsonOrThrow),

  uploadFile: async (uri: string, name: string, mimeType?: string): Promise<DocumentFull> => {
    const form = new FormData();
    // RN multipart file shape
    form.append("file", {
      uri,
      name,
      type: mimeType || "application/octet-stream",
    } as unknown as Blob);
    const res = await fetch(`${BASE}/documents/upload`, { method: "POST", body: form as unknown as BodyInit });
    return jsonOrThrow(res);
  },

  pasteDocument: (name: string, text: string, source: "upload" | "scan" | "paste" = "paste"): Promise<DocumentFull> =>
    fetch(`${BASE}/documents/paste`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, text, source }),
    }).then(jsonOrThrow),

  getChat: (docId: string): Promise<ChatMessage[]> =>
    fetch(`${BASE}/chat/${docId}`).then(jsonOrThrow),

  clearChat: (docId: string): Promise<{ ok: boolean }> =>
    fetch(`${BASE}/chat/${docId}`, { method: "DELETE" }).then(jsonOrThrow),

  postChat: (docId: string, message: string): Promise<ChatMessage> =>
    fetch(`${BASE}/chat/${docId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }).then(jsonOrThrow),

  getReminders: (): Promise<{ reminders: Reminder[] }> =>
    fetch(`${BASE}/reminders`).then(jsonOrThrow),
};
