import { useMemo, useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { theme, severityColor, severityLabel } from "@/src/theme";
import { useDocs } from "@/src/store";
import { api, Reminder, RedFlag } from "@/src/api";

const SEV_ORDER: RedFlag["severity"][] = ["high", "medium", "standard"];

function FlagCard({ flag, index }: { flag: RedFlag; index: number }) {
  const [open, setOpen] = useState(index === 0);
  const color = severityColor(flag.severity);

  return (
    <Pressable
      testID={`flag-card-${index}`}
      style={[styles.card, { borderLeftColor: color, borderLeftWidth: 4 }]}
      onPress={() => setOpen((v) => !v)}
    >
      <View style={styles.cardHead}>
        <View style={[styles.sevBadge, { backgroundColor: `${color}22` }]}>
          <Feather
            name={flag.severity === "high" ? "alert-octagon" : flag.severity === "medium" ? "alert-triangle" : "shield"}
            size={12}
            color={color}
          />
          <Text style={[styles.sevText, { color }]}>{severityLabel(flag.severity)}</Text>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={theme.textMuted} />
      </View>
      <Text style={styles.flagTitle}>{flag.title}</Text>
      {flag.quote ? <Text style={styles.flagQuote}>“{flag.quote}”</Text> : null}
      {open && (
        <View style={styles.whyBox} testID={`why-${index}`}>
          <Text style={styles.whyLabel}>Why this matters</Text>
          <Text style={styles.whyText}>{flag.why_it_matters}</Text>
        </View>
      )}
    </Pressable>
  );
}

function ReminderRow({ r }: { r: Reminder }) {
  const color = r.urgency === "high" ? theme.danger : r.urgency === "medium" ? theme.warning : theme.brand;
  return (
    <View style={[styles.remRow, { borderLeftColor: color, borderLeftWidth: 3 }]} testID={`reminder-${r.label.replace(/\s+/g, "-")}`}>
      <Feather name="bell" size={14} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={styles.remTitle}>{r.label}</Text>
        <Text style={styles.remDate}>
          {r.date_text}{r.relative_days != null ? ` · in ${r.relative_days} days` : ""}
        </Text>
      </View>
    </View>
  );
}

export default function Flags() {
  const insets = useSafeAreaInsets();
  const { selected } = useDocs();
  const [reminders, setReminders] = useState<Reminder[]>([]);

  useEffect(() => {
    api.getReminders().then((r) => setReminders(r.reminders)).catch(() => {});
  }, [selected?.id]);

  const sorted = useMemo(() => {
    const flags = selected?.analysis?.red_flags || [];
    return [...flags].sort(
      (a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity),
    );
  }, [selected]);

  const docReminders = reminders.filter((r) => r.document_id === selected?.id);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Red Flags</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {selected ? selected.name : "No document selected"}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: theme.s.lg, paddingBottom: 120, gap: theme.s.md }}>
        {!selected ? (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Pick a document first</Text></View>
        ) : sorted.length === 0 ? (
          <View style={[styles.empty, { borderColor: "rgba(16,185,129,0.3)" }]} testID="no-flags">
            <Feather name="check-circle" size={36} color={theme.brand} />
            <Text style={[styles.emptyTitle, { color: theme.brand }]}>No red flags found</Text>
            <Text style={styles.emptyBody}>This document looks standard.</Text>
          </View>
        ) : (
          sorted.map((f, i) => <FlagCard key={i} flag={f} index={i} />)
        )}

        {docReminders.length > 0 && (
          <View style={{ marginTop: theme.s.lg, gap: theme.s.sm }}>
            <Text style={styles.sectionTitle}>Mock notifications</Text>
            {docReminders.map((r, i) => <ReminderRow key={i} r={r} />)}
          </View>
        )}
      </ScrollView>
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

  card: {
    backgroundColor: theme.surface, padding: theme.s.lg, borderRadius: theme.r.md,
    borderWidth: 1, borderColor: theme.border, gap: theme.s.sm,
  },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sevBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: theme.r.pill },
  sevText: { fontSize: 11, fontWeight: "700" },
  flagTitle: { color: theme.text, fontSize: 15, fontWeight: "700" },
  flagQuote: { color: theme.textMuted, fontSize: 12, fontStyle: "italic", lineHeight: 18 },

  whyBox: {
    backgroundColor: theme.bg, padding: theme.s.md, borderRadius: theme.r.sm, gap: 4,
    borderWidth: 1, borderColor: theme.border,
  },
  whyLabel: { color: theme.brand, fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 },
  whyText: { color: theme.text, fontSize: 13, lineHeight: 19 },

  empty: {
    alignItems: "center", padding: theme.s["2xl"],
    backgroundColor: theme.surface, borderRadius: theme.r.lg,
    borderWidth: 1, borderColor: theme.border, gap: theme.s.sm,
  },
  emptyTitle: { color: theme.text, fontWeight: "700", fontSize: 15 },
  emptyBody: { color: theme.textMuted, fontSize: 13, textAlign: "center" },

  sectionTitle: { color: theme.text, fontSize: 15, fontWeight: "700", marginTop: theme.s.sm },
  remRow: {
    flexDirection: "row", gap: theme.s.md, alignItems: "center",
    backgroundColor: theme.surface, padding: theme.s.md, borderRadius: theme.r.sm,
  },
  remTitle: { color: theme.text, fontWeight: "600", fontSize: 13 },
  remDate: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
});
