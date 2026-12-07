export const SLOT_MINUTES = 15;
export const MAX_SLOTS = 8;
export const HOLD_MINUTES = 10;

export function timeToMinutes(t) {
  if (!t) return 0;
  const [h, m] = String(t).split(":");
  return Number(h) * 60 + Number(m);
}

export function formatTime(t) {
  if (!t) return "";
  const mins = timeToMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatDate(d) {
  if (!d) return "";
  const [y, mo, day] = String(d).slice(0, 10).split("-").map(Number);
  const date = new Date(y, mo - 1, day);
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function formatDateTime(dt) {
  if (!dt) return "";
  const date = new Date(dt);
  if (Number.isNaN(date.getTime())) return String(dt);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDuration(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n)) return minutes ?? "";
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h && m) return `${h} hr ${m} min`;
  if (h) return `${h} hr`;
  return `${m} min`;
}

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function normalizeStatus(status) {
  const s = String(status || "").toLowerCase().replace(/[\s_-]/g, "");
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("checkedout") || s.includes("complete")) return "completed";
  if (s.includes("checkedin") || s.includes("inuse")) return "checkedin";
  if (s.includes("expire") || s.includes("noshow")) return "expired";
  if (s.includes("pending") || s.includes("hold")) return "pending";
  if (s.includes("confirm") || s.includes("reserved") || s.includes("booked")) return "confirmed";
  return "unknown";
}

export function isOccupied(status) {
  return String(status || "").toLowerCase().includes("occup");
}
