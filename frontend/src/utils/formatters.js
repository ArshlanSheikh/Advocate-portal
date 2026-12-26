import { getApiOrigin } from "../services/api.js";

export function formatDate(value, options = { day: "2-digit", month: "short", year: "numeric" }) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", options);
}

export function formatCurrency(amount, currency = "INR") {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    }).format(num);
  } catch {
    return `₹${num}`;
  }
}

export function formatPaise(paise, currency = "INR") {
  return formatCurrency(Number(paise || 0) / 100, currency);
}

export function resolveMediaUrl(url, fallback = "/images/president-portrait.jpg") {
  if (!url) return fallback;
  if (url.startsWith("/uploads/")) {
    return `${getApiOrigin()}${url}`;
  }
  return url;
}

export function getStatusVariant(status = "") {
  const s = String(status).toLowerCase();
  if (["active", "verified", "approved", "paid", "published", "resolved", "open", "completed", "success", "applied"].includes(s)) {
    return "success";
  }
  if (["pending", "pending_verification", "under_review", "draft", "in_progress", "upcoming", "created", "partially_refunded"].includes(s)) {
    return "warning";
  }
  if (["rejected", "suspended", "expired", "failed", "refunded", "cancelled", "archived", "overdue", "blocked"].includes(s)) {
    return "danger";
  }
  return "neutral";
}

export function splitCommittee(committeeInput) {
  if (!committeeInput) {
    return { president: null, officeBearers: [], executiveMembers: [] };
  }
  if (!Array.isArray(committeeInput) && (committeeInput.president || committeeInput.officeBearers)) {
    return {
      president: committeeInput.president || null,
      officeBearers: committeeInput.officeBearers || [],
      executiveMembers: committeeInput.executiveMembers || [],
    };
  }
  const list = Array.isArray(committeeInput) ? committeeInput : [];
  const president =
    list.find((m) => m.category === "president" || /president$/i.test(m.designation || "")) || null;
  const officeBearers = list.filter(
    (m) =>
      m !== president &&
      (m.category === "office_bearer" ||
        /vice president|secretary|treasurer/i.test(m.designation || ""))
  );
  const executiveMembers = list.filter((m) => m !== president && !officeBearers.includes(m));
  return { president, officeBearers, executiveMembers };
}
