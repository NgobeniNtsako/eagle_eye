import { format, formatDistanceToNowStrict } from "date-fns";

export const fmtDate = (iso, f = "d MMM yyyy") => (iso ? format(new Date(iso), f) : "");
export const fmtAgo = (iso) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true }) : "");
export const fmtBytes = (b = 0) => {
  if (b < 1024) return `${b} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return `${b.toFixed(b < 10 ? 2 : 1)} ${u[i]}`;
};
export const initials = (n = "") => n.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
