import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, DocumentFull, DocumentMeta } from "./api";

interface DocStore {
  docs: DocumentMeta[];
  selectedId: string | null;
  selected: DocumentFull | null;
  loading: boolean;
  refresh: () => Promise<void>;
  selectDoc: (id: string | null) => Promise<void>;
  registerNewDoc: (doc: DocumentFull) => Promise<void>;
  removeDoc: (id: string) => Promise<void>;
}

const Ctx = createContext<DocStore | null>(null);

export function DocProvider({ children }: { children: React.ReactNode }) {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DocumentFull | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listDocuments();
      setDocs(list);
      if (!selectedId && list.length > 0) {
        const first = list.find((d) => d.status === "ready") || list[0];
        setSelectedId(first.id);
        const full = await api.getDocument(first.id);
        setSelected(full);
      }
    } catch (e) {
      console.warn("refresh failed", e);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const selectDoc = useCallback(async (id: string | null) => {
    setSelectedId(id);
    if (!id) {
      setSelected(null);
      return;
    }
    try {
      const full = await api.getDocument(id);
      setSelected(full);
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const registerNewDoc = useCallback(async (doc: DocumentFull) => {
    setSelected(doc);
    setSelectedId(doc.id);
    const list = await api.listDocuments();
    setDocs(list);
  }, []);

  const removeDoc = useCallback(async (id: string) => {
    await api.deleteDocument(id);
    const list = await api.listDocuments();
    setDocs(list);
    if (selectedId === id) {
      const next = list.find((d) => d.status === "ready") || list[0] || null;
      if (next) {
        setSelectedId(next.id);
        setSelected(await api.getDocument(next.id));
      } else {
        setSelectedId(null);
        setSelected(null);
      }
    }
  }, [selectedId]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Ctx.Provider value={{ docs, selectedId, selected, loading, refresh, selectDoc, registerNewDoc, removeDoc }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDocs() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDocs must be used inside DocProvider");
  return v;
}
