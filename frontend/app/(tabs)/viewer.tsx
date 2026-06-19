import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { theme } from "@/src/theme";
import { useDocs } from "@/src/store";

type Tab = "original" | "summary";

function EmptyState() {
  return (
    <View style={styles.empty} testID="empty-viewer">
      <Feather name="layout" size={36} color={theme.textDim} />
      <Text style={styles.emptyTitle}>No document selected</Text>
      <Text style={styles.emptyBody}>Upload or pick a ready document from the Dashboard.</Text>
    </View>
  );
}

function Accordion({ title, bullets, testID }: { title: string; bullets: string[]; testID: string }) {
  const [open, setOpen] = useState(true);
  return (
    <View style={styles.accordion} testID={testID}>
      <Pressable style={styles.accordionHead} onPress={() => setOpen((v) => !v)}>
        <Text style={styles.accordionTitle}>{title}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={theme.text} />
      </Pressable>
      {open && (
        <View style={styles.accordionBody}>
          {bullets.length === 0 ? (
            <Text style={styles.bulletEmpty}>Nothing notable here.</Text>
          ) : (
            bullets.map((b, i) => (
              <View key={i} style={styles.bulletRow}>
                <View style={styles.bulletDot} />
                <Text style={styles.bulletText}>{b}</Text>
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}

export default function Viewer() {
  const insets = useSafeAreaInsets();
  const { selected } = useDocs();
  const [tab, setTab] = useState<Tab>("summary");

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Split Viewer</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {selected ? selected.name : "Pick a document to view"}
        </Text>
      </View>

      <View style={styles.tabs}>
        <Pressable
          testID="tab-original"
          style={[styles.tabBtn, tab === "original" && styles.tabBtnActive]}
          onPress={() => setTab("original")}
        >
          <Text style={[styles.tabText, tab === "original" && styles.tabTextActive]}>Original</Text>
        </Pressable>
        <Pressable
          testID="tab-summary"
          style={[styles.tabBtn, tab === "summary" && styles.tabBtnActive]}
          onPress={() => setTab("summary")}
        >
          <Text style={[styles.tabText, tab === "summary" && styles.tabTextActive]}>Plain English</Text>
        </Pressable>
      </View>

      {!selected ? (
        <View style={{ padding: theme.s.lg }}><EmptyState /></View>
      ) : tab === "original" ? (
        <ScrollView
          style={styles.paperWrap}
          contentContainerStyle={{ padding: theme.s.lg, paddingBottom: 120 }}
          testID="original-scroll"
        >
          <View style={styles.paper}>
            <Text style={styles.paperText}>{selected.original_text}</Text>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: theme.s.lg, paddingBottom: 120, gap: theme.s.md }}
          testID="summary-scroll"
        >
          {selected.analysis ? (
            <>
              <View style={styles.hookBox} testID="hook-box">
                <Feather name="zap" size={18} color={theme.brand} />
                <Text style={styles.hookText}>{selected.analysis.hook}</Text>
              </View>
              {selected.analysis.summary_sections.map((s, i) => (
                <Accordion
                  key={i}
                  title={s.title}
                  bullets={s.bullets}
                  testID={`accordion-${s.title.toLowerCase().replace(/\s+/g, "-")}`}
                />
              ))}
            </>
          ) : (
            <Text style={styles.bulletEmpty}>
              {selected.status === "processing" ? "Still analyzing this document…" :
               selected.status === "failed" ? `Analysis failed: ${selected.error || "unknown error"}` :
               "No analysis yet."}
            </Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    paddingHorizontal: theme.s.lg, paddingTop: theme.s.lg, paddingBottom: theme.s.md,
    borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surface,
  },
  title: { color: theme.text, fontSize: 22, fontWeight: "800" },
  subtitle: { color: theme.textMuted, fontSize: 12, marginTop: 2 },

  tabs: {
    flexDirection: "row", padding: 4, margin: theme.s.lg, marginBottom: 0,
    backgroundColor: theme.surface, borderRadius: theme.r.md,
    borderWidth: 1, borderColor: theme.border,
  },
  tabBtn: { flex: 1, paddingVertical: theme.s.sm, alignItems: "center", borderRadius: theme.r.sm },
  tabBtnActive: { backgroundColor: theme.surfaceAlt },
  tabText: { color: theme.textMuted, fontWeight: "600", fontSize: 13 },
  tabTextActive: { color: theme.text },

  paperWrap: { flex: 1 },
  paper: {
    backgroundColor: theme.surfacePaper, padding: theme.s.lg, borderRadius: theme.r.md,
  },
  paperText: { color: theme.onPaper, fontSize: 13, lineHeight: 20 },

  hookBox: {
    flexDirection: "row", gap: theme.s.md,
    backgroundColor: "rgba(16,185,129,0.08)",
    padding: theme.s.lg, borderRadius: theme.r.md,
    borderWidth: 1, borderColor: "rgba(16,185,129,0.3)",
    alignItems: "flex-start",
  },
  hookText: { color: theme.text, fontSize: 14, lineHeight: 20, flex: 1, fontWeight: "600" },

  accordion: {
    backgroundColor: theme.surface, borderRadius: theme.r.md,
    borderWidth: 1, borderColor: theme.border, overflow: "hidden",
  },
  accordionHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: theme.s.lg,
  },
  accordionTitle: { color: theme.text, fontWeight: "700", fontSize: 15 },
  accordionBody: { paddingHorizontal: theme.s.lg, paddingBottom: theme.s.lg, gap: theme.s.sm },
  bulletRow: { flexDirection: "row", gap: theme.s.md, alignItems: "flex-start" },
  bulletDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.brand, marginTop: 7 },
  bulletText: { color: theme.text, fontSize: 13, lineHeight: 19, flex: 1 },
  bulletEmpty: { color: theme.textMuted, fontSize: 13, fontStyle: "italic" },

  empty: {
    alignItems: "center", padding: theme.s["2xl"],
    backgroundColor: theme.surface, borderRadius: theme.r.lg,
    borderWidth: 1, borderColor: theme.border, gap: theme.s.sm,
  },
  emptyTitle: { color: theme.text, fontWeight: "700", fontSize: 15 },
  emptyBody: { color: theme.textMuted, fontSize: 13, textAlign: "center" },
});
