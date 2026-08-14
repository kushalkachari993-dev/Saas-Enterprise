const API_BASE_KEY = "tradeos_react_fastapi_base";
const DEFAULT_API_BASE = import.meta.env.VITE_FASTAPI_BASE_URL || "http://localhost:8000";

let csrfToken = "";

export class ApiError extends Error {
  constructor(message, { status = 0, path = "", payload = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.path = path;
    this.payload = payload;
    this.sessionExpired = status === 401;
    this.permissionDenied = status === 403;
  }
}

export function getSavedApiBase() {
  return localStorage.getItem(API_BASE_KEY) || DEFAULT_API_BASE;
}

export function saveApiBase(apiBase) {
  localStorage.setItem(API_BASE_KEY, apiBase);
}

async function parsePayload(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json();
  return {};
}

function formatError(payload, fallback) {
  if (typeof payload.detail === "string") return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail.map((item) => `${item.loc?.slice(-1)[0] || "field"}: ${item.msg}`).join("; ");
  }
  return fallback;
}

async function request(apiBase, path, options = {}) {
  let response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method: options.method || "GET",
      credentials: "include",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.csrfToken ? { "x-csrf-token": options.csrfToken } : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (error) {
    throw new ApiError("Cannot reach the FastAPI backend. Check the API base URL and server status.", { path });
  }
  const payload = await parsePayload(response);
  if (!response.ok) throw new ApiError(formatError(payload, `Request failed with ${response.status}`), { status: response.status, path, payload });
  return payload;
}

async function ensureCsrf(apiBase) {
  if (csrfToken) return csrfToken;
  const payload = await request(apiBase, "/auth/csrf");
  csrfToken = payload.csrf_token || "";
  return csrfToken;
}

async function unsafe(apiBase, path, options = {}) {
  const token = await ensureCsrf(apiBase);
  return request(apiBase, path, { ...options, csrfToken: token });
}

export const fastApi = {
  async loadReadiness(apiBase) {
    const response = await fetch(`${apiBase}/ready/deep`, { credentials: "include" });
    const payload = await parsePayload(response);
    if (response.ok) return payload;
    if (response.status === 503 && payload.detail) return payload.detail;
    throw new Error(formatError(payload, `Readiness check failed with ${response.status}`));
  },
  async loadSession(apiBase) {
    const [user, tenantContext, tenantUsage] = await Promise.all([
      request(apiBase, "/auth/me"),
      request(apiBase, "/tenants/current"),
      request(apiBase, "/tenants/usage")
    ]);
    return { user, tenantContext, tenantUsage };
  },
  async login(apiBase, body) {
    csrfToken = "";
    return request(apiBase, "/auth/login", { method: "POST", body });
  },
  async register(apiBase, body) {
    csrfToken = "";
    return request(apiBase, "/auth/register", { method: "POST", body });
  },
  async devSeed(apiBase) {
    csrfToken = "";
    return request(apiBase, "/auth/dev-seed", { method: "POST" });
  },
  async logout(apiBase) {
    const token = await ensureCsrf(apiBase);
    const payload = await request(apiBase, "/auth/logout", { method: "POST", csrfToken: token });
    csrfToken = "";
    return payload;
  },
  async loadBusinessData(apiBase) {
    const requests = [
      ["customers", "Customers", () => request(apiBase, "/customers")],
      ["customerGroups", "Customer groups", () => request(apiBase, "/customer-groups")],
      ["products", "Products", () => request(apiBase, "/products")],
      ["prices", "Daily prices", () => request(apiBase, "/daily-prices")],
      ["suppliers", "Suppliers", () => request(apiBase, "/suppliers")],
      ["inventorySummary", "Inventory summary", () => request(apiBase, "/inventory/summary")],
      ["inventoryBatches", "Inventory batches", () => request(apiBase, "/inventory/batches")],
      ["purchaseOrders", "Purchase orders", () => request(apiBase, "/purchase-orders")],
      ["salesOrders", "Sales orders", () => request(apiBase, "/sales-orders")],
      ["payments", "Payments", () => request(apiBase, "/payments")],
      ["paymentSummary", "Payment summary", () => request(apiBase, "/payments/summary")],
      ["notifications", "Notifications", () => request(apiBase, "/notifications")],
      ["notificationTemplates", "Notification templates", () => request(apiBase, "/notifications/templates")],
      ["aiInsights", "AI insights", () => request(apiBase, "/notifications/ai/insights")],
      ["aiUsage", "AI usage", () => request(apiBase, "/notifications/ai/usage")],
      ["roles", "Roles", () => request(apiBase, "/team/roles")],
      ["teamMembers", "Team members", () => request(apiBase, "/team/members")],
      ["auditLogs", "Audit logs", () => request(apiBase, "/audit-logs")],
      ["auditSummary", "Audit summary", () => request(apiBase, "/audit-logs/summary")],
      ["billing", "Billing", () => request(apiBase, "/billing/overview")]
    ];
    const results = await Promise.allSettled(requests.map(([, , loader]) => loader()));
    const errors = [];
    const data = Object.fromEntries(
      requests.map(([key, label], index) => {
        const result = results[index];
        if (result.status === "fulfilled") return [key, result.value];
        const reason = result.reason;
        if (reason?.sessionExpired) throw reason;
        errors.push({ key, label, message: reason?.message || "Request failed" });
        return [key, defaultBusinessValue(key)];
      })
    );
    return { data, errors };
  },
  createCustomer(apiBase, body) {
    return unsafe(apiBase, "/customers", { method: "POST", body });
  },
  updateCustomer(apiBase, customerId, body) {
    return unsafe(apiBase, `/customers/${customerId}`, { method: "PATCH", body });
  },
  deactivateCustomer(apiBase, customerId) {
    return unsafe(apiBase, `/customers/${customerId}`, { method: "DELETE" });
  },
  createProduct(apiBase, body) {
    return unsafe(apiBase, "/products", { method: "POST", body });
  },
  updateProduct(apiBase, productId, body) {
    return unsafe(apiBase, `/products/${productId}`, { method: "PATCH", body });
  },
  deactivateProduct(apiBase, productId) {
    return unsafe(apiBase, `/products/${productId}`, { method: "DELETE" });
  },
  createDailyPrice(apiBase, body) {
    return unsafe(apiBase, "/daily-prices", { method: "POST", body });
  },
  createSupplier(apiBase, body) {
    return unsafe(apiBase, "/suppliers", { method: "POST", body });
  },
  createInventoryBatch(apiBase, body) {
    return unsafe(apiBase, "/inventory/batches", { method: "POST", body });
  },
  createPurchaseOrder(apiBase, body) {
    return unsafe(apiBase, "/purchase-orders", { method: "POST", body });
  },
  createSalesOrder(apiBase, body) {
    return unsafe(apiBase, "/sales-orders", { method: "POST", body });
  },
  dispatchSalesOrder(apiBase, orderId) {
    return unsafe(apiBase, `/sales-orders/${orderId}/dispatch`, { method: "POST" });
  },
  updateSalesPayment(apiBase, orderId, paymentStatus) {
    return unsafe(apiBase, `/sales-orders/${orderId}/payment`, { method: "PATCH", body: { payment_status: paymentStatus } });
  },
  createPayment(apiBase, body) {
    return unsafe(apiBase, "/payments", { method: "POST", body });
  },
  createNotification(apiBase, body) {
    return unsafe(apiBase, "/notifications", { method: "POST", body });
  },
  approveNotification(apiBase, notificationId) {
    return unsafe(apiBase, `/notifications/${notificationId}/approve`, { method: "POST" });
  },
  queueNotification(apiBase, notificationId) {
    return unsafe(apiBase, `/notifications/${notificationId}/queue`, { method: "POST" });
  },
  retryNotification(apiBase, notificationId) {
    return unsafe(apiBase, `/notifications/${notificationId}/retry-failed`, { method: "POST" });
  },
  generateAiMessage(apiBase, insightType) {
    return unsafe(apiBase, "/notifications/ai/generate", { method: "POST", body: { insight_type: insightType } });
  },
  approveAiInsight(apiBase, insightId) {
    return unsafe(apiBase, `/notifications/ai/insights/${insightId}/approve`, { method: "POST" });
  },
  createTeamMember(apiBase, body) {
    return unsafe(apiBase, "/team/members", { method: "POST", body });
  },
  startBillingCheckout(apiBase, planKey) {
    return unsafe(apiBase, "/billing/checkout", { method: "POST", body: { plan_key: planKey } });
  },
  completeBillingCheckout(apiBase, providerSessionId) {
    return unsafe(apiBase, `/billing/checkout/${providerSessionId}/complete`, { method: "POST" });
  },
  changeBillingPlan(apiBase, planKey) {
    return unsafe(apiBase, "/billing/subscription/change-plan", { method: "POST", body: { plan_key: planKey } });
  },
  cancelBillingSubscription(apiBase) {
    return unsafe(apiBase, "/billing/subscription/cancel", { method: "POST" });
  }
};

function defaultBusinessValue(key) {
  if (["paymentSummary", "aiUsage", "auditSummary"].includes(key)) return {};
  if (key === "billing") return { plans: [], subscription: null, invoices: [] };
  return [];
}
