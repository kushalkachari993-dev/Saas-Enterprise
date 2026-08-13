import { statusClass } from "../lib/format.js";

export function StatusPill({ value }) {
  return <span className={`status-pill ${statusClass(value)}`}>{value}</span>;
}
