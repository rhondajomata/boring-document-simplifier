import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Modal,
  TextInput,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";

import { theme } from "@/src/theme";
import { useDocs } from "@/src/store";
import { api, DocumentMeta } from "@/src/api";

const SAMPLE_TEXT = `RENTAL LEASE AGREEMENT

This Lease commences on March 1, 2026, for an initial term of twelve (12) months. Tenant agrees to pay $2,400 USD per month, due on the 1st calendar day of each month, with a late fee of $75 if paid after the 5th.

AUTO-RENEWAL: Upon expiration of the initial term, this Lease shall automatically renew on a month-to-month basis at a rent escalated by 8% annually, unless either party provides written notice of non-renewal at least 90 days prior to expiration.

EARLY TERMINATION: Tenant may terminate this Lease only upon payment of liquidated damages equal to two (2) months rent plus forfeiture of the security deposit ($4,800 total penalty).

INDEMNIFICATION: Tenant shall defend, indemnify, and hold Landlord harmless from any and all claims arising from Tenant's use of the Premises, including but not limited to bodily injury, even where caused by Landlord's negligence.

SECURITY DEPOSIT: $2,400, refundable within 60 days of move-out, less any deductions for damages beyond ordinary wear and tear, at Landlord's sole discretion.`;

function StatusBadge({ status }: { status: DocumentMeta["status"] }) {
  const color =
    status === "ready" ? theme.brand : status === "processing" ? theme.warning : theme.danger;
  const bg =
    status === "ready" ? "rgba(16,185,129,0.15)" :
    status === "processing" ? "rgba(245,158,11,0.15)" :
    "rgba(239,68,68,0.15)";
  const label = status === "ready" ? "Ready" : status === "processing" ? "Processing" : "Failed";
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} testID={`status-badge-${status}`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export default function Dashboard() {
  const insets = useSafeAreaInsets();
  const { docs, refresh, registerNewDoc, selectDoc, removeDoc, loading } = useDocs();
  const [uploading, setUploading] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteName, setPasteName] = useState("Pasted document");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    docs.forEach((d) => (d.tags || []).forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (activeTag && !(d.tags || []).includes(activeTag)) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [docs, search, activeTag]);

  useEffect(() => {
    if (activeTag && !allTags.includes(activeTag)) setActiveTag(null);
  }, [allTags, activeTag]);

  const handleUpload = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "text/plain",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const file = res.assets[0];
      setUploading(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const doc = await api.uploadFile(file.uri, file.name, file.mimeType || undefined);
      await registerNewDoc(doc);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  }, [registerNewDoc]);

  const handleScan = useCallback(async () => {
    // Mock camera scan: ingest sample lease text
    setErrorMsg(null);
    setUploading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const doc = await api.pasteDocument("Scanned Lease (mock).pdf", SAMPLE_TEXT, "scan");
      await registerNewDoc(doc);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Scan failed";
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  }, [registerNewDoc]);

  const handlePasteSubmit = useCallback(async () => {
    if (!pasteText.trim()) return;
    setUploading(true);
    setPasteOpen(false);
    try {
      const doc = await api.pasteDocument(pasteName || "Pasted document", pasteText, "paste");
      await registerNewDoc(doc);
      setPasteText("");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed";
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  }, [pasteText, pasteName, registerNewDoc]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header} testID="dashboard-header">
        <Text style={styles.title}>Boring</Text>
        <Text style={styles.subtitle}>Make any contract make sense.</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: theme.s.lg, paddingBottom: 120 }}
        refreshControl={<RefreshControl tintColor={theme.text} refreshing={loading} onRefresh={refresh} />}
      >
        {/* Action Cards */}
        <View style={styles.actionsRow}>
          <Pressable
            testID="upload-pdf-button"
            style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.85 }]}
            onPress={handleUpload}
            disabled={uploading}
          >
            <View style={[styles.actionIconBox, { backgroundColor: "rgba(16,185,129,0.15)" }]}>
              <Feather name="upload-cloud" size={28} color={theme.brand} />
            </View>
            <Text style={styles.actionTitle}>Upload PDF</Text>
            <Text style={styles.actionSub}>PDF, DOCX or TXT</Text>
          </Pressable>
          <Pressable
            testID="camera-scan-button"
            style={({ pressed }) => [styles.actionCard, pressed && { opacity: 0.85 }]}
            onPress={handleScan}
            disabled={uploading}
          >
            <View style={[styles.actionIconBox, { backgroundColor: "rgba(245,158,11,0.15)" }]}>
              <Feather name="camera" size={28} color={theme.warning} />
            </View>
            <Text style={styles.actionTitle}>Camera Scan</Text>
            <Text style={styles.actionSub}>Demo lease sample</Text>
          </Pressable>
        </View>

        <Pressable
          testID="paste-text-button"
          style={styles.pasteRow}
          onPress={() => setPasteOpen(true)}
          disabled={uploading}
        >
          <Feather name="clipboard" size={18} color={theme.textMuted} />
          <Text style={styles.pasteText}>Paste contract text instead</Text>
          <Feather name="chevron-right" size={18} color={theme.textMuted} />
        </Pressable>

        {uploading && (
          <View style={styles.loaderBox} testID="uploading-indicator">
            <ActivityIndicator color={theme.brand} />
            <Text style={styles.loaderText}>Encrypting & Analyzing…</Text>
          </View>
        )}

        {errorMsg && (
          <View style={styles.errorBox} testID="error-box">
            <Feather name="alert-circle" size={16} color={theme.danger} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* Recent docs */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Recent Documents</Text>
          <Text style={styles.sectionCount}>{filteredDocs.length}/{docs.length}</Text>
        </View>

        {docs.length > 0 && (
          <>
            <View style={styles.searchRow} testID="search-row">
              <Feather name="search" size={16} color={theme.textMuted} />
              <TextInput
                testID="search-input"
                placeholder="Search by name…"
                placeholderTextColor={theme.textDim}
                value={search}
                onChangeText={setSearch}
                style={styles.searchInput}
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch("")} testID="search-clear">
                  <Feather name="x" size={16} color={theme.textMuted} />
                </Pressable>
              )}
            </View>

            {allTags.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tagFilterRow}
                style={styles.tagFilterScroll}
              >
                <Pressable
                  testID="tag-filter-all"
                  onPress={() => setActiveTag(null)}
                  style={[styles.filterChip, !activeTag && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, !activeTag && styles.filterChipTextActive]}>All</Text>
                </Pressable>
                {allTags.map((t) => {
                  const active = activeTag === t;
                  return (
                    <Pressable
                      key={t}
                      testID={`tag-filter-${t}`}
                      onPress={() => setActiveTag(active ? null : t)}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                    >
                      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>#{t}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </>
        )}

        {filteredDocs.length === 0 && docs.length > 0 && (
          <View style={styles.empty} testID="empty-filtered">
            <Feather name="search" size={28} color={theme.textDim} />
            <Text style={styles.emptyTitle}>No matches</Text>
            <Text style={styles.emptyBody}>Try a different search or tag.</Text>
          </View>
        )}

        {docs.length === 0 && !uploading && (
          <View style={styles.empty} testID="empty-state">
            <Feather name="file-text" size={36} color={theme.textDim} />
            <Text style={styles.emptyTitle}>No documents yet</Text>
            <Text style={styles.emptyBody}>Scan or upload a contract to simplify it.</Text>
          </View>
        )}

        {filteredDocs.map((d) => (
          <Pressable
            key={d.id}
            testID={`doc-row-${d.id}`}
            style={styles.docRow}
            onPress={() => selectDoc(d.id)}
            onLongPress={() => removeDoc(d.id)}
          >
            <View style={styles.docIconBox}>
              <Feather name="file-text" size={20} color={theme.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.docName} numberOfLines={1}>{d.name}</Text>
              <Text style={styles.docMeta}>
                {new Date(d.created_at).toLocaleDateString()} · {Math.ceil(d.char_count / 1000)}k chars
              </Text>
              {d.tags && d.tags.length > 0 && (
                <View style={styles.tagRow}>
                  {d.tags.map((t) => (
                    <View key={t} style={styles.docTag}>
                      <Text style={styles.docTagText}>#{t}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
            <StatusBadge status={d.status} />
          </Pressable>
        ))}
      </ScrollView>

      <Modal
        visible={pasteOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPasteOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalRoot}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setPasteOpen(false)} />
          <View style={styles.modalCard} testID="paste-modal">
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Paste contract text</Text>
            <TextInput
              testID="paste-name-input"
              style={styles.modalInput}
              placeholder="Document name"
              placeholderTextColor={theme.textDim}
              value={pasteName}
              onChangeText={setPasteName}
            />
            <TextInput
              testID="paste-text-input"
              style={[styles.modalInput, { minHeight: 160, textAlignVertical: "top" }]}
              placeholder="Paste the contract or policy here…"
              placeholderTextColor={theme.textDim}
              multiline
              value={pasteText}
              onChangeText={setPasteText}
            />
            <Pressable
              testID="paste-submit-button"
              style={styles.primaryBtn}
              onPress={handlePasteSubmit}
            >
              <Text style={styles.primaryBtnText}>Analyze</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    paddingHorizontal: theme.s.lg,
    paddingBottom: theme.s.md,
    paddingTop: theme.s.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.surface,
  },
  title: { color: theme.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { color: theme.textMuted, fontSize: 13, marginTop: 2 },

  actionsRow: { flexDirection: "row", gap: theme.s.md },
  actionCard: {
    flex: 1,
    backgroundColor: theme.surface,
    padding: theme.s.lg,
    borderRadius: theme.r.lg,
    borderWidth: 1,
    borderColor: theme.border,
  },
  actionIconBox: {
    width: 48, height: 48, borderRadius: theme.r.md,
    alignItems: "center", justifyContent: "center",
    marginBottom: theme.s.md,
  },
  actionTitle: { color: theme.text, fontSize: 16, fontWeight: "700" },
  actionSub: { color: theme.textMuted, fontSize: 12, marginTop: 2 },

  pasteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.s.md,
    marginTop: theme.s.md,
    backgroundColor: theme.surface,
    paddingHorizontal: theme.s.lg,
    paddingVertical: theme.s.md,
    borderRadius: theme.r.md,
    borderWidth: 1,
    borderColor: theme.border,
  },
  pasteText: { color: theme.textMuted, flex: 1, fontSize: 14 },

  loaderBox: {
    flexDirection: "row", gap: theme.s.md, alignItems: "center",
    marginTop: theme.s.lg, padding: theme.s.lg, borderRadius: theme.r.md,
    backgroundColor: "rgba(16,185,129,0.08)",
    borderWidth: 1, borderColor: "rgba(16,185,129,0.3)",
  },
  loaderText: { color: theme.brand, fontWeight: "600" },

  errorBox: {
    flexDirection: "row", gap: theme.s.sm, alignItems: "center",
    marginTop: theme.s.md, padding: theme.s.md, borderRadius: theme.r.md,
    backgroundColor: "rgba(239,68,68,0.08)",
    borderWidth: 1, borderColor: "rgba(239,68,68,0.3)",
  },
  errorText: { color: theme.danger, flex: 1, fontSize: 13 },

  sectionHead: {
    marginTop: theme.s.xl, marginBottom: theme.s.md,
    flexDirection: "row", justifyContent: "space-between", alignItems: "baseline",
  },
  sectionTitle: { color: theme.text, fontSize: 18, fontWeight: "700" },
  sectionCount: { color: theme.textMuted, fontSize: 13 },

  empty: {
    alignItems: "center", padding: theme.s["2xl"],
    backgroundColor: theme.surface, borderRadius: theme.r.lg,
    borderWidth: 1, borderColor: theme.border, gap: theme.s.sm,
  },
  emptyTitle: { color: theme.text, fontWeight: "700", fontSize: 15 },
  emptyBody: { color: theme.textMuted, fontSize: 13, textAlign: "center" },

  docRow: {
    flexDirection: "row", alignItems: "center", gap: theme.s.md,
    padding: theme.s.md, marginBottom: theme.s.sm,
    backgroundColor: theme.surface, borderRadius: theme.r.md,
    borderWidth: 1, borderColor: theme.border,
  },
  docIconBox: {
    width: 40, height: 40, borderRadius: theme.r.sm,
    backgroundColor: theme.surfaceAlt, alignItems: "center", justifyContent: "center",
  },
  docName: { color: theme.text, fontWeight: "600", fontSize: 14 },
  docMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },

  badge: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.r.pill,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  dot: { width: 6, height: 6, borderRadius: 3 },

  searchRow: {
    flexDirection: "row", alignItems: "center", gap: theme.s.sm,
    backgroundColor: theme.surface, borderRadius: theme.r.md,
    paddingHorizontal: theme.s.md, paddingVertical: theme.s.sm,
    borderWidth: 1, borderColor: theme.border, marginBottom: theme.s.sm,
  },
  searchInput: { flex: 1, color: theme.text, fontSize: 14, paddingVertical: 4 },

  tagFilterScroll: { maxHeight: 56, flexGrow: 0, marginBottom: theme.s.sm },
  tagFilterRow: { gap: theme.s.sm, paddingVertical: theme.s.sm, alignItems: "center" },
  filterChip: {
    height: 36, paddingHorizontal: theme.s.md,
    borderRadius: theme.r.pill, borderWidth: 1, borderColor: theme.border,
    backgroundColor: theme.surface, justifyContent: "center", flexShrink: 0,
  },
  filterChipActive: { backgroundColor: theme.brand, borderColor: theme.brand },
  filterChipText: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
  filterChipTextActive: { color: theme.bg },

  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  docTag: {
    paddingHorizontal: 8, paddingVertical: 2,
    backgroundColor: theme.surfaceAlt, borderRadius: theme.r.pill,
  },
  docTagText: { color: theme.textMuted, fontSize: 10, fontWeight: "600" },

  modalRoot: { flex: 1, justifyContent: "flex-end" },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)" },
  modalCard: {
    backgroundColor: theme.surface,
    padding: theme.s.lg,
    borderTopLeftRadius: theme.r.lg,
    borderTopRightRadius: theme.r.lg,
    paddingBottom: theme.s["2xl"],
    gap: theme.s.md,
  },
  modalHandle: {
    width: 40, height: 4, backgroundColor: theme.surfaceAlt,
    borderRadius: 2, alignSelf: "center", marginBottom: theme.s.sm,
  },
  modalTitle: { color: theme.text, fontSize: 18, fontWeight: "700" },
  modalInput: {
    backgroundColor: theme.bg,
    color: theme.text,
    borderRadius: theme.r.md,
    padding: theme.s.md,
    borderWidth: 1, borderColor: theme.border,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: theme.brand,
    paddingVertical: theme.s.md,
    borderRadius: theme.r.md,
    alignItems: "center",
  },
  primaryBtnText: { color: theme.bg, fontWeight: "800", fontSize: 15 },
});
