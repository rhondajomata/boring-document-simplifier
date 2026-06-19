import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { theme } from "@/src/theme";
import { useDocs } from "@/src/store";
import { api, ChatMessage } from "@/src/api";

const QUICK_CHIPS = [
  "Can I cancel early?",
  "Are there hidden fees?",
  "When does it auto-renew?",
  "What am I waiving?",
  "Summarize in 1 sentence.",
];

export default function Chat() {
  const insets = useSafeAreaInsets();
  const { selected } = useDocs();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    api.getChat(selected.id).then(setMessages).catch(() => {});
  }, [selected]);

  const send = useCallback(
    async (text: string) => {
      if (!selected || !text.trim()) return;
      if (selected.status !== "ready") return;
      const optimistic: ChatMessage = {
        id: `tmp-${Date.now()}`,
        document_id: selected.id,
        role: "user",
        content: text,
        created_at: new Date().toISOString(),
      };
      setMessages((m) => [...m, optimistic]);
      setInput("");
      setSending(true);
      try {
        const reply = await api.postChat(selected.id, text);
        // Refresh full history (server stored user + assistant)
        const fresh = await api.getChat(selected.id);
        setMessages(fresh);
        // Make sure reply is in list
        if (!fresh.find((m) => m.id === reply.id)) setMessages((m) => [...m, reply]);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Failed to reply";
        setMessages((m) => [
          ...m,
          {
            id: `err-${Date.now()}`,
            document_id: selected.id,
            role: "assistant",
            content: `Sorry, I couldn't answer that. (${msg})`,
            created_at: new Date().toISOString(),
          },
        ]);
      } finally {
        setSending(false);
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      }
    },
    [selected],
  );

  const disabled = !selected || selected.status !== "ready";

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.root, { paddingTop: insets.top }]}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Document Assistant</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {selected ? selected.name : "Pick a ready document"}
        </Text>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: theme.s.lg, paddingBottom: theme.s.lg, gap: theme.s.md }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        testID="chat-scroll"
      >
        {messages.length === 0 && !disabled && (
          <View style={styles.welcome} testID="chat-welcome">
            <Feather name="message-circle" size={28} color={theme.brand} />
            <Text style={styles.welcomeTitle}>Ask anything about this document.</Text>
            <Text style={styles.welcomeBody}>
              I&apos;ll answer in plain English, grounded in your contract.
            </Text>
          </View>
        )}

        {disabled && (
          <View style={styles.welcome}>
            <Feather name="lock" size={28} color={theme.textMuted} />
            <Text style={styles.welcomeTitle}>Chat is locked.</Text>
            <Text style={styles.welcomeBody}>
              {selected ? "This document is still processing or failed." : "Pick a ready document from the Dashboard."}
            </Text>
          </View>
        )}

        {messages.map((m) => (
          <View
            key={m.id}
            style={[
              styles.bubbleRow,
              m.role === "user" ? styles.userRow : styles.aiRow,
            ]}
            testID={`msg-${m.role}-${m.id}`}
          >
            <View
              style={[
                styles.bubble,
                m.role === "user" ? styles.userBubble : styles.aiBubble,
              ]}
            >
              <Text style={[styles.bubbleText, m.role === "user" && { color: theme.bg }]}>
                {m.content}
              </Text>
            </View>
          </View>
        ))}

        {sending && (
          <View style={[styles.bubbleRow, styles.aiRow]} testID="typing-indicator">
            <View style={[styles.bubble, styles.aiBubble, { flexDirection: "row", gap: theme.s.sm }]}>
              <ActivityIndicator color={theme.brand} size="small" />
              <Text style={styles.bubbleText}>Reading the document…</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        style={styles.chipsScroll}
      >
        {QUICK_CHIPS.map((c) => (
          <Pressable
            key={c}
            disabled={disabled || sending}
            onPress={() => send(c)}
            style={[styles.chip, (disabled || sending) && { opacity: 0.5 }]}
            testID={`chip-${c.slice(0, 8).replace(/\s+/g, "-")}`}
          >
            <Text style={styles.chipText}>{c}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={[styles.inputRow, { paddingBottom: Math.max(insets.bottom, theme.s.md) }]}>
        <TextInput
          testID="chat-input"
          style={styles.input}
          placeholder={disabled ? "Pick a ready document" : "Ask about your document…"}
          placeholderTextColor={theme.textDim}
          value={input}
          onChangeText={setInput}
          editable={!disabled && !sending}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
        />
        <Pressable
          testID="chat-send-button"
          style={[styles.sendBtn, (disabled || !input.trim() || sending) && { opacity: 0.5 }]}
          onPress={() => send(input)}
          disabled={disabled || !input.trim() || sending}
        >
          <Feather name="send" size={18} color={theme.bg} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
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

  welcome: {
    alignItems: "center", padding: theme.s.xl, gap: theme.s.sm,
    backgroundColor: theme.surface, borderRadius: theme.r.lg,
    borderWidth: 1, borderColor: theme.border,
  },
  welcomeTitle: { color: theme.text, fontWeight: "700", fontSize: 15 },
  welcomeBody: { color: theme.textMuted, fontSize: 13, textAlign: "center" },

  bubbleRow: { flexDirection: "row" },
  userRow: { justifyContent: "flex-end" },
  aiRow: { justifyContent: "flex-start" },
  bubble: { maxWidth: "85%", padding: theme.s.md, borderRadius: theme.r.md },
  userBubble: { backgroundColor: theme.brand, borderBottomRightRadius: 4 },
  aiBubble: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderBottomLeftRadius: 4 },
  bubbleText: { color: theme.text, fontSize: 14, lineHeight: 20 },

  chipsScroll: { maxHeight: 56, flexGrow: 0 },
  chipsRow: { gap: theme.s.sm, paddingHorizontal: theme.s.lg, paddingVertical: theme.s.sm, alignItems: "center" },
  chip: {
    backgroundColor: theme.surface, paddingHorizontal: theme.s.md,
    height: 36, borderRadius: theme.r.pill, borderWidth: 1, borderColor: theme.border,
    flexShrink: 0, justifyContent: "center",
  },
  chipText: { color: theme.text, fontSize: 12, fontWeight: "600" },

  inputRow: {
    flexDirection: "row", gap: theme.s.sm, alignItems: "flex-end",
    paddingHorizontal: theme.s.lg, paddingTop: theme.s.sm,
    backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border,
  },
  input: {
    flex: 1, backgroundColor: theme.bg, color: theme.text,
    paddingHorizontal: theme.s.md, paddingVertical: theme.s.md,
    borderRadius: theme.r.md, borderWidth: 1, borderColor: theme.border,
    fontSize: 14, maxHeight: 100,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: theme.brand, alignItems: "center", justifyContent: "center",
  },
});
