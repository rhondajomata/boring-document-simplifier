export const theme = {
  // Colors
  bg: "#0F172A",
  surface: "#1E293B",
  surfaceAlt: "#334155",
  surfacePaper: "#F8FAFC",
  onPaper: "#0F172A",
  text: "#F8FAFC",
  textMuted: "#94A3B8",
  textDim: "#64748B",
  border: "#334155",
  borderStrong: "#475569",
  brand: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
  info: "#3B82F6",

  // Spacing
  s: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, "3xl": 48 },
  r: { sm: 6, md: 12, lg: 20, pill: 999 },
};

export const severityColor = (sev: string) => {
  if (sev === "high") return theme.danger;
  if (sev === "medium") return theme.warning;
  return theme.brand;
};

export const severityLabel = (sev: string) => {
  if (sev === "high") return "High Risk";
  if (sev === "medium") return "Medium Risk";
  return "Standard Clause";
};
