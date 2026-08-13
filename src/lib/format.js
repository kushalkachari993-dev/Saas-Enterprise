export function currency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

export function number(value) {
  return new Intl.NumberFormat("en-IN").format(Number(value || 0));
}

export function statusClass(value = "") {
  const normalized = value.toLowerCase();
  if (["overdue", "low", "failed", "suspended"].some((item) => normalized.includes(item))) return "bad";
  if (["pending", "partial", "draft", "trial", "queued"].some((item) => normalized.includes(item))) return "warn";
  return "";
}

export function customerGroupName(customer) {
  return customer.group || customer.customer_group || customer.type || "general";
}
