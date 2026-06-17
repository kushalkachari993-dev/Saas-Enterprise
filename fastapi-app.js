const fastapiState = {
  apiBase: localStorage.getItem("tradeos_fastapi_base") || "http://localhost:8000",
  token: "",
  csrfToken: "",
  user: null,
  mfaSetup: null,
  tenantContext: null,
  tenantUsage: null,
  customers: [],
  customerGroups: [],
  customerImportResult: "",
  products: [],
  prices: [],
  suppliers: [],
  inventorySummary: [],
  inventoryBatches: [],
  stockMovements: [],
  purchases: [],
  salesOrders: [],
  payments: [],
  paymentSummary: null,
  notifications: [],
  notificationLogs: [],
  notificationTemplates: [],
  aiInsights: [],
  auditLogs: [],
  auditSummary: null,
  teamMembers: [],
  teamRoles: [],
  view: "overview",
  filters: {
    inventory: "all",
    purchases: "all",
    sales: "all",
    payments: "all",
    notifications: "all"
  },
  auditFilters: {
    action: "",
    entityType: "",
    dateFrom: "",
    dateTo: ""
  }
};

const authView = document.querySelector("#authView");
const fastapiView = document.querySelector("#fastapiView");
const fastapiTitle = document.querySelector("#fastapiTitle");
const apiStatus = document.querySelector("#apiStatus");
const apiBaseInput = document.querySelector("#apiBaseInput");
const editModal = document.querySelector("#editModal");
const editModalForm = document.querySelector("#editModalForm");
const editModalTitle = document.querySelector("#editModalTitle");
const editModalFields = document.querySelector("#editModalFields");
const editModalHint = document.querySelector("#editModalHint");
const editModalClose = document.querySelector("#editModalClose");
const editModalCancel = document.querySelector("#editModalCancel");
let activeEditSubmit = null;

apiBaseInput.value = fastapiState.apiBase;

function money(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function headers() {
  const base = { "content-type": "application/json" };
  if (fastapiState.token) base.authorization = `Bearer ${fastapiState.token}`;
  if (fastapiState.csrfToken) base["x-csrf-token"] = fastapiState.csrfToken;
  return base;
}

function isUnsafeMethod(options = {}) {
  return ["POST", "PUT", "PATCH", "DELETE"].includes((options.method || "GET").toUpperCase());
}

async function ensureCsrfToken() {
  if (fastapiState.csrfToken) return fastapiState.csrfToken;
  const response = await fetch(`${fastapiState.apiBase}/auth/csrf`, {
    credentials: "include"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatApiError(payload));
  fastapiState.csrfToken = payload.csrf_token || "";
  return fastapiState.csrfToken;
}

async function api(path, options = {}) {
  if (isUnsafeMethod(options)) await ensureCsrfToken();
  const response = await fetch(`${fastapiState.apiBase}${path}`, {
    ...options,
    credentials: "include",
    headers: { ...headers(), ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatApiError(payload));
  return payload;
}

async function apiForm(path, formData) {
  await ensureCsrfToken();
  const response = await fetch(`${fastapiState.apiBase}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...(fastapiState.token ? { authorization: `Bearer ${fastapiState.token}` } : {}),
      ...(fastapiState.csrfToken ? { "x-csrf-token": fastapiState.csrfToken } : {})
    },
    body: formData
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatApiError(payload));
  return payload;
}

async function apiDownload(path) {
  const response = await fetch(`${fastapiState.apiBase}${path}`, {
    credentials: "include",
    headers: fastapiState.token ? { authorization: `Bearer ${fastapiState.token}` } : {}
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(formatApiError(payload));
  }
  return response.blob();
}

function formatApiError(payload) {
  if (Array.isArray(payload.detail)) {
    return payload.detail.map((item) => `${item.loc?.join(".") || "field"}: ${item.msg}`).join("; ");
  }
  return payload.detail || payload.error || "API request failed";
}

function setStatus(text, kind = "") {
  apiStatus.className = `tenant-lock ${kind}`;
  apiStatus.textContent = text;
}

function can(permission) {
  const permissions = fastapiState.tenantContext?.permissions || [];
  return permissions.includes("*") || permissions.includes(permission);
}

function disabledWithout(permission, existingDisabled = false) {
  return existingDisabled || !can(permission) ? "disabled" : "";
}

function saveAuth(token) {
  fastapiState.token = "";
}

function dateInFilter(value, filterKey) {
  if (filterKey === "all") return true;
  const input = new Date(`${value}T00:00:00`);
  if (Number.isNaN(input.getTime())) return true;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (filterKey === "today") return input.getTime() === start.getTime();
  if (filterKey === "7d") {
    const from = new Date(start);
    from.setDate(from.getDate() - 6);
    return input >= from && input <= start;
  }
  if (filterKey === "30d") {
    const from = new Date(start);
    from.setDate(from.getDate() - 29);
    return input >= from && input <= start;
  }
  if (filterKey === "month") return input.getFullYear() === today.getFullYear() && input.getMonth() === today.getMonth();
  return true;
}

function timeframeControl(scope) {
  const value = fastapiState.filters[scope] || "all";
  return `
    <label class="filter-control">Time frame
      <select data-time-filter="${scope}">
        ${[
          ["all", "All time"],
          ["today", "Today"],
          ["7d", "Last 7 days"],
          ["30d", "Last 30 days"],
          ["month", "This month"]
        ].map(([optionValue, label]) => `<option value="${optionValue}" ${optionValue === value ? "selected" : ""}>${label}</option>`).join("")}
      </select>
    </label>
  `;
}

function bindTimeframeControls() {
  document.querySelectorAll("[data-time-filter]").forEach((select) => {
    select.addEventListener("change", () => {
      fastapiState.filters[select.dataset.timeFilter] = select.value;
      render();
    });
  });
}

function fieldValue(name) {
  return editModalForm.elements[name]?.value ?? "";
}

function fieldValues(name) {
  return Array.from(editModalForm.querySelectorAll(`[name="${name}"]:checked`)).map((item) => item.value);
}

function inputAttrs(field) {
  const attrs = [];
  if (field.required) attrs.push("required");
  if (field.pattern) attrs.push(`pattern="${field.pattern}"`);
  if (field.maxlength) attrs.push(`maxlength="${field.maxlength}"`);
  if (field.minlength) attrs.push(`minlength="${field.minlength}"`);
  if (field.inputmode) attrs.push(`inputmode="${field.inputmode}"`);
  if (field.placeholder) attrs.push(`placeholder="${field.placeholder}"`);
  if (field.title) attrs.push(`title="${field.title}"`);
  return attrs.join(" ");
}

function validateElements(selectors) {
  const invalid = selectors.map((selector) => document.querySelector(selector)).find((element) => element && !element.reportValidity());
  return !invalid;
}

function openEditModal({ title, hint = "Review changes before saving.", fields, onSubmit }) {
  editModalTitle.textContent = title;
  editModalHint.textContent = hint;
  editModalFields.innerHTML = fields.map((field) => {
    const value = field.value ?? "";
    if (field.type === "select") {
      return `<label>${field.label}<select name="${field.name}">${field.options.map((option) => `<option value="${option.value}" ${String(option.value) === String(value) ? "selected" : ""}>${option.label}</option>`).join("")}</select></label>`;
    }
    if (field.type === "textarea") {
      return `<label class="full-span">${field.label}<textarea name="${field.name}" rows="${field.rows || 5}">${value}</textarea></label>`;
    }
    if (field.type === "checkboxGroup") {
      const selected = new Set(field.values || []);
      return `
        <fieldset class="full-span checkbox-group">
          <legend>${field.label}</legend>
          ${field.options.map((option) => `
            <label>
              <input type="checkbox" name="${field.name}" value="${option.value}" ${selected.has(option.value) ? "checked" : ""}>
              <span>${option.label}</span>
            </label>
          `).join("")}
        </fieldset>
      `;
    }
    return `<label>${field.label}<input name="${field.name}" type="${field.type || "text"}" value="${value}" ${inputAttrs(field)}></label>`;
  }).join("");
  activeEditSubmit = onSubmit;
  editModal.hidden = false;
}

function closeEditModal() {
  editModal.hidden = true;
  editModalFields.innerHTML = "";
  activeEditSubmit = null;
}

async function loadData() {
  try {
    fastapiState.user = await api("/auth/me");
    fastapiState.tenantContext = await api("/tenants/current");
    fastapiState.tenantUsage = await api("/tenants/usage");
    fastapiState.customers = await api("/customers");
    fastapiState.customerGroups = await api("/customer-groups");
    fastapiState.products = await api("/products");
    fastapiState.prices = await api("/daily-prices");
    fastapiState.suppliers = await api("/suppliers");
    fastapiState.inventorySummary = await api("/inventory/summary");
    fastapiState.inventoryBatches = await api("/inventory/batches");
    fastapiState.stockMovements = await api("/inventory/movements");
    fastapiState.purchases = await api("/purchase-orders");
    fastapiState.salesOrders = await api("/sales-orders");
    fastapiState.payments = await api("/payments");
    fastapiState.paymentSummary = await api("/payments/summary");
    fastapiState.notifications = await api("/notifications");
    fastapiState.notificationLogs = await api("/notifications/logs");
    fastapiState.notificationTemplates = await api("/notifications/templates");
    fastapiState.aiInsights = await api("/notifications/ai/insights");
    await loadAuditLogs();
    fastapiState.teamMembers = await api("/team/members");
    fastapiState.teamRoles = await api("/team/roles");
    setStatus(`${fastapiState.tenantContext.tenant.business_name} - ${fastapiState.tenantContext.role}`);
    authView.innerHTML = "";
    render();
  } catch (error) {
    fastapiState.csrfToken = "";
    setStatus(error.message, "bad");
    renderAuth(error.message);
    renderSignedOut();
  }
}

function renderAuth(error = "") {
  const helper = error || "Start the FastAPI backend, then login with the seeded account.";
  authView.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>Login</h2><span class="muted">Uses /auth/login</span></div>
      <div class="form-grid">
        <label>Email<input id="loginEmail" type="email" value="owner@keralarubber.example" required></label>
        <label>Password<input id="loginPassword" type="password" value="password123"></label>
        <label>MFA code<input id="loginMfaCode" inputmode="numeric" maxlength="6" placeholder="Required when enabled"></label>
        <label>API base<input id="loginApiBase" value="${fastapiState.apiBase}"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">${helper}</span><div><button class="secondary-button" id="seedBtn">Create demo account</button> <button class="primary-button" id="loginBtn">Login</button></div></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Password reset</h2><span class="muted">Uses /auth/password-reset</span></div>
      <div class="form-grid">
        <label>Email<input id="resetEmail" type="email" placeholder="employee@example.com"></label>
        <label>Reset token<input id="resetToken" placeholder="Development token"></label>
        <label>New password<input id="resetNewPassword" type="password" minlength="8" placeholder="New password"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted" id="resetHint">Request a token, then confirm a new password.</span><div><button class="secondary-button" id="requestResetBtn">Request reset</button> <button class="primary-button" id="confirmResetBtn">Confirm reset</button></div></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Register tenant</h2><span class="muted">Uses /auth/register</span></div>
      <div class="form-grid">
        <label>Owner<input id="registerOwner" value="Demo Owner"></label>
        <label>Business<input id="registerBusiness" value="Demo Rubber Traders"></label>
        <label>Email<input id="registerEmail" type="email" value="demo${Date.now()}@tradeos.example" required></label>
        <label>Password<input id="registerPassword" type="password" value="password123"></label>
        <label>Phone<input id="registerPhone" type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="9876541020" title="Enter a valid 10 digit mobile number" value="9876541020"></label>
        <label>Location<input id="registerLocation" value="Kottayam, Kerala"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Creates user, tenant, owner membership, and token.</span><button class="primary-button" id="registerBtn">Create account</button></div>
    </div>
  `;
  document.querySelector("#loginBtn").addEventListener("click", login);
  document.querySelector("#seedBtn").addEventListener("click", seedDemo);
  document.querySelector("#registerBtn").addEventListener("click", registerTenant);
  document.querySelector("#requestResetBtn").addEventListener("click", requestPasswordReset);
  document.querySelector("#confirmResetBtn").addEventListener("click", confirmPasswordReset);
}

function renderSignedOut() {
  fastapiTitle.textContent = "Connect to FastAPI";
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Real backend client</h2><span class="status-pill warn">Waiting for login</span></div>
      <p class="summary-text">Start the FastAPI backend, then log in or register a new tenant. This screen uses real API calls, bearer tokens, and server-side tenant scoping.</p>
    </section>
  `;
}

async function login() {
  if (!validateElements(["#loginEmail", "#loginPassword", "#loginApiBase"])) return;
  fastapiState.apiBase = document.querySelector("#loginApiBase").value.trim();
  localStorage.setItem("tradeos_fastapi_base", fastapiState.apiBase);
  apiBaseInput.value = fastapiState.apiBase;
  const payload = await api("/auth/login", {
    method: "POST",
    body: {
      email: document.querySelector("#loginEmail").value.trim(),
      password: document.querySelector("#loginPassword").value,
      mfa_code: document.querySelector("#loginMfaCode").value.trim() || null
    }
  });
  if (payload.mfa_required) {
    setStatus("Enter your MFA code and login again.", "warn");
    return;
  }
  saveAuth(payload.access_token);
  await loadData();
}

async function seedDemo() {
  const payload = await api("/auth/dev-seed", { method: "POST" });
  saveAuth(payload.access_token);
  await loadData();
}

async function registerTenant() {
  if (!validateElements(["#registerOwner", "#registerBusiness", "#registerEmail", "#registerPassword", "#registerPhone"])) return;
  const payload = await api("/auth/register", {
    method: "POST",
    body: {
      owner_name: document.querySelector("#registerOwner").value.trim(),
      business_name: document.querySelector("#registerBusiness").value.trim(),
      email: document.querySelector("#registerEmail").value.trim(),
      password: document.querySelector("#registerPassword").value,
      phone: document.querySelector("#registerPhone").value.trim(),
      location: document.querySelector("#registerLocation").value.trim()
    }
  });
  saveAuth(payload.access_token);
  await loadData();
}

async function requestPasswordReset() {
  if (!validateElements(["#resetEmail"])) return;
  const payload = await api("/auth/password-reset/request", {
    method: "POST",
    body: { email: document.querySelector("#resetEmail").value.trim() }
  });
  document.querySelector("#resetHint").textContent = payload.reset_token ? "Development reset token copied into the token field." : payload.message;
  if (payload.reset_token) document.querySelector("#resetToken").value = payload.reset_token;
}

async function confirmPasswordReset() {
  if (!validateElements(["#resetToken", "#resetNewPassword"])) return;
  const payload = await api("/auth/password-reset/confirm", {
    method: "POST",
    body: {
      token: document.querySelector("#resetToken").value.trim(),
      new_password: document.querySelector("#resetNewPassword").value
    }
  });
  document.querySelector("#resetHint").textContent = payload.message;
}

function render() {
  document.querySelectorAll("[data-fastapi-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.fastapiView === fastapiState.view);
  });
  const views = {
    overview: renderOverview,
    customers: renderCustomers,
    customerGroups: renderCustomerGroups,
    products: renderProducts,
    prices: renderPrices,
    suppliers: renderSuppliers,
    inventory: renderInventory,
    purchases: renderPurchases,
    sales: renderSales,
    payments: renderPayments,
    notifications: renderNotifications,
    audit: renderAuditLogs,
    team: renderTeam
  };
  views[fastapiState.view]();
}

async function loadAuditLogs() {
  if (!can("audit:read")) {
    fastapiState.auditLogs = [];
    fastapiState.auditSummary = { total: 0, by_entity_type: {} };
    return;
  }
  const params = new URLSearchParams();
  if (fastapiState.auditFilters.action) params.set("action", fastapiState.auditFilters.action);
  if (fastapiState.auditFilters.entityType) params.set("entity_type", fastapiState.auditFilters.entityType);
  if (fastapiState.auditFilters.dateFrom) params.set("date_from", fastapiState.auditFilters.dateFrom);
  if (fastapiState.auditFilters.dateTo) params.set("date_to", fastapiState.auditFilters.dateTo);
  params.set("limit", "100");
  fastapiState.auditLogs = await api(`/audit-logs?${params.toString()}`);
  fastapiState.auditSummary = await api("/audit-logs/summary");
}

function renderOverview() {
  const tenant = fastapiState.tenantContext.tenant;
  const usage = fastapiState.tenantUsage?.usage || {};
  const today = new Date().toISOString().slice(0, 10);
  const todaysSales = fastapiState.salesOrders.filter((item) => item.order_date === today);
  const pendingOrders = fastapiState.salesOrders.filter((item) => item.dispatch_status !== "dispatched" || item.delivery_status !== "delivered");
  const pendingPayments = fastapiState.payments.filter((item) => item.status !== "paid");
  const overduePayments = pendingPayments.filter((item) => item.due_date && item.due_date < today);
  const lowStockItems = fastapiState.inventorySummary.filter((item) => Number(item.available_quantity || 0) <= 100);
  const latestPrices = latestPricesByProduct();
  const recentNotifications = fastapiState.notifications.slice(0, 4);
  const latestInsight = fastapiState.aiInsights[0];
  const topCustomers = topCustomersBySales();
  const topSuppliers = topSuppliersByPurchases();
  const actionItems = dashboardActionItems({ latestPrices, lowStockItems, pendingOrders, overduePayments, recentNotifications });
  fastapiTitle.textContent = tenant.business_name;
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Today's sales", money(sumAmounts(todaysSales, "total_amount")), `${todaysSales.length} order(s) today`)}
      ${metric("Current inventory", totalAvailableStock(), `${lowStockItems.length} low stock item(s)`)}
      ${metric("Latest prices", latestPrices.length, "Product rates available")}
      ${metric("Pending orders", pendingOrders.length, "Dispatch or delivery needed")}
      ${metric("Pending payments", money(fastapiState.paymentSummary?.total_pending || 0), `${overduePayments.length} overdue`)}
      ${metric("Notifications", fastapiState.notifications.length, "Drafts, approvals, sends")}
    </section>
    <section class="dashboard-grid">
      <article class="panel">
        <div class="panel-head"><h2>Today at a glance</h2><span class="status-pill">Owner view</span></div>
        <div class="insight-list">
          <span><strong>${fastapiState.customers.length}</strong> active/customer records</span>
          <span><strong>${fastapiState.products.length}</strong> products managed</span>
          <span><strong>${fastapiState.suppliers.length}</strong> suppliers available</span>
          <span><strong>${fastapiState.tenantContext.role}</strong> current role</span>
        </div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Plan usage</h2><span class="status-pill">${fastapiState.tenantUsage?.plan_name || tenant.plan_key}</span></div>
        <div class="record-grid">
          ${["customers", "products", "team_members", "ai_generations", "notifications"].map((key) => {
            const item = usage[key] || { used: 0, limit: null, remaining: null };
            const label = key.replace("_", " ");
            return `<div class="action-row"><strong>${label}</strong><span>${item.used} / ${item.limit ?? "unlimited"}</span></div>`;
          }).join("")}
        </div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Action needed</h2><span class="status-pill ${actionItems.length ? "warn" : ""}">${actionItems.length || "Clear"}</span></div>
        <div class="record-grid">${actionItems.map((item) => `<div class="action-row"><strong>${item.title}</strong><span>${item.detail}</span></div>`).join("") || "<p class=\"muted\">No urgent actions right now.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Daily prices</h2><button class="secondary-button" data-dashboard-view="prices">Update price</button></div>
        <div class="price-list">${latestPrices.slice(0, 5).map((item) => `<div class="price-row"><strong>${productName(item.product_id)}</strong><strong>${money(item.price)}</strong><span class="muted">${item.price_date}</span></div>`).join("") || "<p class=\"muted\">No daily prices yet.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Inventory health</h2><button class="secondary-button" data-dashboard-view="inventory">Open inventory</button></div>
        <div class="record-grid">${fastapiState.inventorySummary.slice(0, 5).map((item) => `<div class="stock-row"><strong>${item.product_name}</strong><span>${item.available_quantity} ${item.unit_type} available</span><span class="status-pill ${Number(item.available_quantity || 0) <= 100 ? "warn" : ""}">${Number(item.available_quantity || 0) <= 100 ? "low" : "ok"}</span></div>`).join("") || "<p class=\"muted\">No inventory batches yet.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Payments</h2><button class="secondary-button" data-dashboard-view="payments">Open ledger</button></div>
        <div class="record-grid">${pendingPayments.slice(0, 5).map((item) => `<div class="action-row"><strong>${partyName(item.party_type, item.party_id)}</strong><span>${money(Number(item.amount_due || 0) - Number(item.amount_paid || 0))} pending, due ${item.due_date || "not set"}</span></div>`).join("") || "<p class=\"muted\">No pending payments.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Sales pipeline</h2><button class="secondary-button" data-dashboard-view="sales">Open sales</button></div>
        <div class="record-grid">${pendingOrders.slice(0, 5).map((item) => `<div class="action-row"><strong>${money(item.total_amount)}</strong><span>${item.dispatch_status}, payment ${item.payment_status}, ${item.order_date}</span></div>`).join("") || "<p class=\"muted\">No pending sales orders.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Top customers</h2><button class="secondary-button" data-dashboard-view="customers">Open customers</button></div>
        <div class="record-grid">${topCustomers.map((item) => `<div class="action-row"><strong>${item.name}</strong><span>${money(item.total)} across ${item.orders} order(s)</span></div>`).join("") || "<p class=\"muted\">No customer sales yet.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Top suppliers</h2><button class="secondary-button" data-dashboard-view="suppliers">Open suppliers</button></div>
        <div class="record-grid">${topSuppliers.map((item) => `<div class="action-row"><strong>${item.name}</strong><span>${money(item.total)} across ${item.orders} purchase(s)</span></div>`).join("") || "<p class=\"muted\">No supplier purchases yet.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Recent notifications</h2><button class="secondary-button" data-dashboard-view="notifications">Open notifications</button></div>
        <div class="record-grid">${recentNotifications.map((item) => `<div class="action-row"><strong>${item.status}</strong><span>${item.channel}, ${item.recipient_count || 0} recipient(s)</span></div>`).join("") || "<p class=\"muted\">No notification activity yet.</p>"}</div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>Recent activity</h2><button class="secondary-button" data-dashboard-view="audit" ${disabledWithout("audit:read")}>Open audit</button></div>
        <div class="timeline">
          ${fastapiState.auditLogs.slice(0, 5).map((item) => `<article><strong>${item.action}</strong><span>${item.actor_name || item.actor_email || "System"} on ${item.entity_type || "record"}</span><small>${item.created_at.replace("T", " ").slice(0, 16)}</small></article>`).join("") || "<p class=\"muted\">No activity yet.</p>"}
        </div>
      </article>
      <article class="panel">
        <div class="panel-head"><h2>AI business summary</h2><button class="secondary-button" id="dashboardAiSummaryBtn" ${disabledWithout("notifications:write")}>Generate</button></div>
        <p class="summary-text">${latestInsight?.generated_text || "Generate a business summary from the Notifications module data."}</p>
      </article>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Business workspace</h2><span class="status-pill">Authenticated</span></div>
      <div class="flow-row" style="grid-template-columns: repeat(4, 1fr);">
        <span>${tenant.slug}</span><span>${tenant.industry}</span><span>${tenant.status}</span><span>${tenant.plan_key || "free"} plan</span>
      </div>
    </section>
  `;
  document.querySelectorAll("[data-dashboard-view]").forEach((button) => {
    button.addEventListener("click", () => {
      fastapiState.view = button.dataset.dashboardView;
      render();
    });
  });
  document.querySelector("#dashboardAiSummaryBtn").addEventListener("click", generateDashboardSummary);
}

function metric(label, value, detail) {
  return `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${detail}</small></article>`;
}

function sumAmounts(items, field) {
  return items.reduce((total, item) => total + Number(item[field] || 0), 0);
}

function totalAvailableStock() {
  const total = fastapiState.inventorySummary.reduce((sum, item) => sum + Number(item.available_quantity || 0), 0);
  return Number.isInteger(total) ? String(total) : total.toFixed(3);
}

function latestPricesByProduct() {
  const byProduct = new Map();
  fastapiState.prices.forEach((price) => {
    const current = byProduct.get(price.product_id);
    if (!current || price.price_date > current.price_date || (price.price_date === current.price_date && price.created_at > current.created_at)) {
      byProduct.set(price.product_id, price);
    }
  });
  return Array.from(byProduct.values()).sort((a, b) => b.price_date.localeCompare(a.price_date));
}

function dashboardActionItems({ latestPrices, lowStockItems, pendingOrders, overduePayments, recentNotifications }) {
  const items = [];
  if (!latestPrices.length) items.push({ title: "Update today's price", detail: "No latest price is available for customers." });
  if (lowStockItems.length) items.push({ title: "Low stock warning", detail: `${lowStockItems.length} product(s) are at or below 100 available units.` });
  if (pendingOrders.length) items.push({ title: "Pending dispatch/delivery", detail: `${pendingOrders.length} sales order(s) still need movement.` });
  if (overduePayments.length) items.push({ title: "Overdue payments", detail: `${overduePayments.length} payment(s) need follow-up.` });
  if (recentNotifications.some((item) => item.status === "draft")) items.push({ title: "Approve price messages", detail: "Draft notifications must be approved before sending." });
  return items.slice(0, 5);
}

function topCustomersBySales() {
  const totals = new Map();
  fastapiState.salesOrders.forEach((order) => {
    const current = totals.get(order.customer_id) || { total: 0, orders: 0 };
    current.total += Number(order.total_amount || 0);
    current.orders += 1;
    totals.set(order.customer_id, current);
  });
  return Array.from(totals.entries())
    .map(([customerId, value]) => ({ name: partyName("customer", customerId), ...value }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
}

function topSuppliersByPurchases() {
  const totals = new Map();
  fastapiState.purchases.forEach((purchase) => {
    const current = totals.get(purchase.supplier_id) || { total: 0, orders: 0 };
    current.total += Number(purchase.total_amount || 0);
    current.orders += 1;
    totals.set(purchase.supplier_id, current);
  });
  return Array.from(totals.entries())
    .map(([supplierId, value]) => ({ name: partyName("supplier", supplierId), ...value }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
}

async function generateDashboardSummary() {
  await api("/notifications/ai/generate", {
    method: "POST",
    body: { insight_type: "business_summary" }
  });
  await loadData();
  fastapiState.view = "overview";
  render();
}

function renderCustomers() {
  fastapiTitle.textContent = "Customers";
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Add customer</h2><span class="muted">POST /customers</span></div>
      <div class="form-grid">
        <label>Name<input id="customerName" placeholder="Customer name" required></label>
        <label>Phone<input id="customerPhone" type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="9876543210" title="Enter a valid 10 digit mobile number"></label>
        <label>Email<input id="customerEmail" type="email" placeholder="customer@example.com"></label>
        <label>Location<input id="customerLocation" placeholder="City"></label>
        <label>Group<select id="customerGroup">${customerGroupOptions()}</select></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">The backend assigns tenant_id from your token.</span><button class="primary-button" id="addCustomerBtn" ${disabledWithout("customers:write")}>Add customer</button></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Import and export</h2><span class="muted">CSV customer data</span></div>
      <div class="form-grid">
        <label class="full-span">CSV file<input id="customerImportFile" type="file" accept=".csv,text/csv"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;">
        <span class="muted" id="customerImportResult">${fastapiState.customerImportResult || "Columns: name, phone, email, location, customer_type, customer_group, notification_preference, notes."}</span>
        <div class="topbar-actions">
          <button class="secondary-button" id="exportCustomersBtn" ${disabledWithout("customers:write")}>Export CSV</button>
          <button class="primary-button" id="importCustomersBtn" ${disabledWithout("customers:write")}>Import CSV</button>
        </div>
      </div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Name</th><th>Phone</th><th>Location</th><th>Type</th><th>Group</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${fastapiState.customers.map((item) => `<tr><td><strong>${item.name}</strong></td><td>${item.phone || ""}</td><td>${item.location || ""}</td><td>${item.customer_type}</td><td>${item.customer_group || "general"}</td><td>${item.is_active ? item.payment_status : "inactive"}</td><td><button class="secondary-button" data-edit-customer="${item.id}" ${disabledWithout("customers:write")}>Edit</button> <button class="secondary-button" data-delete-customer="${item.id}" ${disabledWithout("customers:write", !item.is_active)}>${item.is_active ? "Delete" : "Deleted"}</button></td></tr>`).join("")}</tbody>
      </table>
    </section>
  `;
  document.querySelector("#addCustomerBtn").addEventListener("click", addCustomer);
  document.querySelector("#exportCustomersBtn").addEventListener("click", exportCustomers);
  document.querySelector("#importCustomersBtn").addEventListener("click", importCustomers);
  document.querySelectorAll("[data-edit-customer]").forEach((button) => button.addEventListener("click", () => editCustomer(button.dataset.editCustomer)));
  document.querySelectorAll("[data-delete-customer]").forEach((button) => button.addEventListener("click", () => deleteCustomer(button.dataset.deleteCustomer)));
}

async function exportCustomers() {
  const blob = await apiDownload("/customers/export");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "customers.csv";
  link.click();
  URL.revokeObjectURL(url);
}

async function importCustomers() {
  const file = document.querySelector("#customerImportFile").files[0];
  const result = document.querySelector("#customerImportResult");
  if (!file) {
    result.textContent = "Choose a CSV file first.";
    return;
  }
  const formData = new FormData();
  formData.append("file", file);
  const payload = await apiForm("/customers/import", formData);
  fastapiState.customerImportResult = `Imported ${payload.created}, failed ${payload.failed}${payload.errors.length ? `: ${payload.errors.slice(0, 3).map((error) => `row ${error.row} ${error.field} ${error.message}`).join("; ")}` : "."}`;
  result.textContent = fastapiState.customerImportResult;
  await loadData();
  fastapiState.view = "customers";
  render();
}

async function addCustomer() {
  if (!validateElements(["#customerName", "#customerPhone", "#customerEmail"])) return;
  await api("/customers", {
    method: "POST",
    body: {
      name: document.querySelector("#customerName").value.trim(),
      phone: document.querySelector("#customerPhone").value.trim(),
      email: document.querySelector("#customerEmail").value.trim() || null,
      location: document.querySelector("#customerLocation").value.trim(),
      customer_group: document.querySelector("#customerGroup").value.trim() || "general"
    }
  });
  await loadData();
  fastapiState.view = "customers";
  render();
}

async function editCustomer(customerId) {
  const customer = fastapiState.customers.find((item) => item.id === customerId);
  if (!customer) return;
  openEditModal({
    title: "Edit customer",
    fields: [
      { name: "name", label: "Name", value: customer.name },
      { name: "phone", label: "Phone", type: "tel", inputmode: "numeric", pattern: "[6-9][0-9]{9}", maxlength: "10", placeholder: "9876543210", title: "Enter a valid 10 digit mobile number", value: customer.phone || "" },
      { name: "email", label: "Email", type: "email", placeholder: "customer@example.com", value: customer.email || "" },
      { name: "location", label: "Location", value: customer.location || "" },
      { name: "customer_type", label: "Category", value: customer.customer_type || "retail" },
      { name: "customer_group", label: "Group", type: "select", value: customer.customer_group || "general", options: customerGroups().map((group) => ({ value: group, label: group })) },
      { name: "payment_status", label: "Payment status", value: customer.payment_status || "current" }
    ],
    onSubmit: async () => {
      await api(`/customers/${customerId}`, {
        method: "PATCH",
        body: {
          name: fieldValue("name"),
          phone: fieldValue("phone"),
          email: fieldValue("email") || null,
          location: fieldValue("location"),
          customer_type: fieldValue("customer_type"),
          customer_group: fieldValue("customer_group") || "general",
          payment_status: fieldValue("payment_status")
        }
      });
      await loadData();
      fastapiState.view = "customers";
      render();
    }
  });
}

async function deleteCustomer(customerId) {
  if (!confirm("Deactivate this customer?")) return;
  await api(`/customers/${customerId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "customers";
  render();
}

function renderCustomerGroups() {
  fastapiTitle.textContent = "Customer groups";
  const activeGroups = fastapiState.customerGroups.filter((group) => group.is_active);
  const archivedGroups = fastapiState.customerGroups.filter((group) => !group.is_active);
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Active groups", activeGroups.length, "Available for customer assignment")}
      ${metric("Archived groups", archivedGroups.length, "Hidden from new targeting")}
      ${metric("Grouped customers", fastapiState.customers.filter((customer) => customer.customer_group).length, "Assigned customer records")}
      ${metric("Largest group", largestCustomerGroupLabel(), "By active customer count")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Create group</h2><span class="muted">POST /customer-groups</span></div>
      <div class="form-grid">
        <label>Name<input id="customerGroupName" placeholder="vip"></label>
        <label>Description<input id="customerGroupDescription" placeholder="Wholesale buyers, route A, VIP accounts"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Groups are tenant-scoped and used by notification targeting.</span><button class="primary-button" id="createCustomerGroupBtn" ${disabledWithout("customers:write")}>Create group</button></div>
    </section>
    <section class="record-grid">
      ${fastapiState.customerGroups.map((group) => `
        <article class="record-card">
          <div class="toolbar"><strong>${group.name}</strong><span class="status-pill ${group.is_active ? "" : "warn"}">${group.is_active ? "active" : "archived"}</span></div>
          <span class="muted">${group.customer_count} active customer(s)</span>
          <p class="summary-text">${group.description || "No description"}</p>
          <div class="topbar-actions">
            <button class="secondary-button" data-edit-customer-group="${group.id}" ${disabledWithout("customers:write")}>Edit</button>
            <button class="secondary-button" data-move-customer-group="${group.id}" ${disabledWithout("customers:write", !group.is_active)}>Move customers</button>
            <button class="secondary-button" data-archive-customer-group="${group.id}" ${disabledWithout("customers:write", !group.is_active)}>Archive</button>
          </div>
        </article>
      `).join("") || "<p class=\"muted\">No customer groups yet.</p>"}
    </section>
  `;
  document.querySelector("#createCustomerGroupBtn").addEventListener("click", createCustomerGroup);
  document.querySelectorAll("[data-edit-customer-group]").forEach((button) => button.addEventListener("click", () => editCustomerGroup(button.dataset.editCustomerGroup)));
  document.querySelectorAll("[data-move-customer-group]").forEach((button) => button.addEventListener("click", () => moveCustomersToGroup(button.dataset.moveCustomerGroup)));
  document.querySelectorAll("[data-archive-customer-group]").forEach((button) => button.addEventListener("click", () => archiveCustomerGroup(button.dataset.archiveCustomerGroup)));
}

function largestCustomerGroupLabel() {
  const group = [...fastapiState.customerGroups].sort((a, b) => Number(b.customer_count || 0) - Number(a.customer_count || 0))[0];
  return group ? `${group.name}: ${group.customer_count}` : "No groups";
}

async function createCustomerGroup() {
  await api("/customer-groups", {
    method: "POST",
    body: {
      name: document.querySelector("#customerGroupName").value.trim(),
      description: document.querySelector("#customerGroupDescription").value.trim() || null
    }
  });
  await loadData();
  fastapiState.view = "customerGroups";
  render();
}

async function editCustomerGroup(groupId) {
  const group = fastapiState.customerGroups.find((item) => item.id === groupId);
  if (!group) return;
  openEditModal({
    title: "Edit customer group",
    fields: [
      { name: "name", label: "Name", value: group.name },
      { name: "description", label: "Description", value: group.description || "" },
      { name: "is_active", label: "Status", type: "select", value: String(group.is_active), options: [{ value: "true", label: "active" }, { value: "false", label: "archived" }] }
    ],
    onSubmit: async () => {
      await api(`/customer-groups/${groupId}`, {
        method: "PATCH",
        body: {
          name: fieldValue("name"),
          description: fieldValue("description") || null,
          is_active: fieldValue("is_active") === "true"
        }
      });
      await loadData();
      fastapiState.view = "customerGroups";
      render();
    }
  });
}

async function moveCustomersToGroup(groupId) {
  const group = fastapiState.customerGroups.find((item) => item.id === groupId);
  if (!group) return;
  openEditModal({
    title: `Move customers to ${group.name}`,
    fields: [
      { name: "customer_ids", label: "Customers", type: "checkboxGroup", values: [], options: fastapiState.customers.filter((customer) => customer.is_active).map((customer) => ({ value: customer.id, label: `${customer.name} - ${customer.customer_group || "general"}` })) }
    ],
    onSubmit: async () => {
      const customerIds = fieldValues("customer_ids");
      if (!customerIds.length) throw new Error("Select at least one customer");
      await api(`/customer-groups/${groupId}/customers`, {
        method: "POST",
        body: { customer_ids: customerIds }
      });
      await loadData();
      fastapiState.view = "customerGroups";
      render();
    }
  });
}

async function archiveCustomerGroup(groupId) {
  if (!confirm("Archive this group? Move customers out first if it is still in use.")) return;
  await api(`/customer-groups/${groupId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "customerGroups";
  render();
}

function renderProducts() {
  fastapiTitle.textContent = "Products";
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Add product</h2><span class="muted">POST /products</span></div>
      <div class="form-grid">
        <label>Name<input id="productName" placeholder="RSS-4"></label>
        <label>Unit<select id="productUnit"><option>kg</option><option>ton</option><option>packet</option><option>piece</option></select></label>
        <label>Default price<input id="productPrice" type="number" placeholder="185"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Products are isolated inside the current tenant.</span><button class="primary-button" id="addProductBtn" ${disabledWithout("products:write")}>Add product</button></div>
    </section>
    <section class="record-grid">${fastapiState.products.map((item) => `<article class="record-card"><div class="toolbar"><strong>${item.name}</strong><span class="status-pill ${item.status === "inactive" ? "warn" : ""}">${item.status}</span></div><span class="muted">${item.unit_type}, ${money(item.default_price)}</span><div class="topbar-actions"><button class="secondary-button" data-edit-product="${item.id}" ${disabledWithout("products:write")}>Edit</button><button class="secondary-button" data-delete-product="${item.id}" ${disabledWithout("products:write", item.status === "inactive")}>${item.status === "inactive" ? "Deleted" : "Delete"}</button></div></article>`).join("")}</section>
  `;
  document.querySelector("#addProductBtn").addEventListener("click", addProduct);
  document.querySelectorAll("[data-edit-product]").forEach((button) => button.addEventListener("click", () => editProduct(button.dataset.editProduct)));
  document.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", () => deleteProduct(button.dataset.deleteProduct)));
}

async function addProduct() {
  await api("/products", {
    method: "POST",
    body: {
      name: document.querySelector("#productName").value.trim(),
      unit_type: document.querySelector("#productUnit").value,
      default_price: Number(document.querySelector("#productPrice").value || 0)
    }
  });
  await loadData();
  fastapiState.view = "products";
  render();
}

async function editProduct(productId) {
  const product = fastapiState.products.find((item) => item.id === productId);
  if (!product) return;
  openEditModal({
    title: "Edit product",
    fields: [
      { name: "name", label: "Name", value: product.name },
      { name: "unit_type", label: "Unit", type: "select", value: product.unit_type, options: ["kg", "ton", "packet", "piece"].map((unit) => ({ value: unit, label: unit })) },
      { name: "default_price", label: "Default price", type: "number", value: product.default_price },
      { name: "status", label: "Status", type: "select", value: product.status, options: ["active", "inactive", "paused"].map((status) => ({ value: status, label: status })) }
    ],
    onSubmit: async () => {
      await api(`/products/${productId}`, {
        method: "PATCH",
        body: {
          name: fieldValue("name"),
          unit_type: fieldValue("unit_type"),
          default_price: Number(fieldValue("default_price") || 0),
          status: fieldValue("status")
        }
      });
      await loadData();
      fastapiState.view = "products";
      render();
    }
  });
}

async function deleteProduct(productId) {
  if (!confirm("Mark this product inactive?")) return;
  await api(`/products/${productId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "products";
  render();
}

function renderPrices() {
  fastapiTitle.textContent = "Daily prices";
  fastapiView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Add daily price</h2><span class="muted">POST /daily-prices</span></div>
        <div class="form-grid">
          <label>Product<select id="priceProduct">${fastapiState.products.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
          <label>Price<input id="priceValue" type="number" placeholder="185"></label>
          <label>Date<input id="priceDate" type="date" value="2026-06-11"></label>
        </div>
        <div class="toolbar" style="margin-top: 12px;"><span class="muted">Previous price is calculated by the backend.</span><button class="primary-button" id="addPriceBtn" ${disabledWithout("prices:write")}>Save price</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Price history</h2><span class="muted">GET /daily-prices</span></div>
        <div class="price-list">${fastapiState.prices.map((item) => `<div class="price-row"><strong>${productName(item.product_id)}</strong><strong>${money(item.price)}</strong><span class="muted">${item.price_date}</span></div>`).join("")}</div>
      </div>
    </section>
  `;
  document.querySelector("#addPriceBtn").addEventListener("click", addPrice);
}

function productName(productId) {
  return fastapiState.products.find((item) => item.id === productId)?.name || "Product";
}

async function addPrice() {
  await api("/daily-prices", {
    method: "POST",
    body: {
      product_id: document.querySelector("#priceProduct").value,
      price: Number(document.querySelector("#priceValue").value || 0),
      price_date: document.querySelector("#priceDate").value
    }
  });
  await loadData();
  fastapiState.view = "prices";
  render();
}

function renderSuppliers() {
  fastapiTitle.textContent = "Suppliers";
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Add supplier</h2><span class="muted">POST /suppliers</span></div>
      <div class="form-grid">
        <label>Name<input id="supplierName" placeholder="Highrange Collections" required></label>
        <label>Phone<input id="supplierPhone" type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="9876543210" title="Enter a valid 10 digit mobile number"></label>
        <label>Location<input id="supplierLocation" placeholder="Pala"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Suppliers are tenant-scoped.</span><button class="primary-button" id="addSupplierBtn" ${disabledWithout("suppliers:write")}>Add supplier</button></div>
    </section>
    <section class="record-grid">${fastapiState.suppliers.map((item) => `<article class="record-card"><div class="toolbar"><strong>${item.name}</strong><span class="status-pill">Score ${item.reliability_score}</span></div><span class="muted">${item.location || ""} ${item.phone || ""}</span><div class="topbar-actions"><button class="secondary-button" data-edit-supplier="${item.id}" ${disabledWithout("suppliers:write")}>Edit</button><button class="secondary-button" data-delete-supplier="${item.id}" ${disabledWithout("suppliers:write")}>Delete</button></div></article>`).join("")}</section>
  `;
  document.querySelector("#addSupplierBtn").addEventListener("click", addSupplier);
  document.querySelectorAll("[data-edit-supplier]").forEach((button) => button.addEventListener("click", () => editSupplier(button.dataset.editSupplier)));
  document.querySelectorAll("[data-delete-supplier]").forEach((button) => button.addEventListener("click", () => deleteSupplier(button.dataset.deleteSupplier)));
}

async function addSupplier() {
  if (!validateElements(["#supplierName", "#supplierPhone"])) return;
  await api("/suppliers", {
    method: "POST",
    body: {
      name: document.querySelector("#supplierName").value.trim(),
      phone: document.querySelector("#supplierPhone").value.trim(),
      location: document.querySelector("#supplierLocation").value.trim(),
      reliability_score: 80
    }
  });
  await loadData();
  fastapiState.view = "suppliers";
  render();
}

async function editSupplier(supplierId) {
  const supplier = fastapiState.suppliers.find((item) => item.id === supplierId);
  if (!supplier) return;
  openEditModal({
    title: "Edit supplier",
    fields: [
      { name: "name", label: "Name", value: supplier.name },
      { name: "phone", label: "Phone", type: "tel", inputmode: "numeric", pattern: "[6-9][0-9]{9}", maxlength: "10", placeholder: "9876543210", title: "Enter a valid 10 digit mobile number", value: supplier.phone || "" },
      { name: "location", label: "Location", value: supplier.location || "" },
      { name: "reliability_score", label: "Reliability score", type: "number", value: supplier.reliability_score || 0 }
    ],
    onSubmit: async () => {
      await api(`/suppliers/${supplierId}`, {
        method: "PATCH",
        body: {
          name: fieldValue("name"),
          phone: fieldValue("phone"),
          location: fieldValue("location"),
          reliability_score: Number(fieldValue("reliability_score") || 0)
        }
      });
      await loadData();
      fastapiState.view = "suppliers";
      render();
    }
  });
}

async function deleteSupplier(supplierId) {
  if (!confirm("Delete this supplier? This can fail if the supplier is already used.")) return;
  await api(`/suppliers/${supplierId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "suppliers";
  render();
}

function renderInventory() {
  fastapiTitle.textContent = "Inventory";
  const filteredMovements = fastapiState.stockMovements.filter((item) => dateInFilter(item.created_at?.slice(0, 10), fastapiState.filters.inventory));
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Batches", fastapiState.inventoryBatches.length, "Warehouse lots")}
      ${metric("Movements", filteredMovements.length, "Stock history in range")}
      ${metric("Products stocked", fastapiState.inventorySummary.filter((item) => Number(item.total_quantity) > 0).length, "With stock")}
      ${metric("Low stock alerts", "Next", "Sales module will consume this")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Add inventory batch</h2><span class="muted">POST /inventory/batches</span></div>
      <div class="form-grid">
        <label>Product<select id="batchProduct">${fastapiState.products.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Supplier<select id="batchSupplier"><option value="">No supplier</option>${fastapiState.suppliers.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Quantity<input id="batchQuantity" type="number" placeholder="1000"></label>
        <label>Warehouse<input id="batchWarehouse" value="main"></label>
        <label>Quality<input id="batchQuality" placeholder="A"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Creates a batch and stock_in movement.</span><button class="primary-button" id="addBatchBtn" ${disabledWithout("inventory:write")}>Add batch</button></div>
    </section>
    <section class="table-panel">
      <div class="toolbar" style="padding: 12px 14px;">
        <div><h2>Inventory summary</h2><span class="muted">Stock totals are current. Movement count follows the filter.</span></div>
        ${timeframeControl("inventory")}
      </div>
      <table>
        <thead><tr><th>Product</th><th>Total</th><th>Reserved</th><th>Damaged</th><th>Available</th><th>Unit</th></tr></thead>
        <tbody>${fastapiState.inventorySummary.map((item) => `<tr><td><strong>${item.product_name}</strong></td><td>${item.total_quantity}</td><td>${item.reserved_quantity}</td><td>${item.damaged_quantity}</td><td>${item.available_quantity}</td><td>${item.unit_type}</td></tr>`).join("")}</tbody>
      </table>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Stock movements</h2><span class="muted">${filteredMovements.length} in selected range</span></div>
      <div class="record-grid">${filteredMovements.map((item) => `<article class="record-card"><strong>${productName(item.product_id)}</strong><span class="muted">${item.movement_type}, ${item.quantity}, ${item.created_at?.slice(0, 10) || ""}</span></article>`).join("") || "<p class=\"muted\">No movements in this time frame.</p>"}</div>
    </section>
  `;
  document.querySelector("#addBatchBtn").addEventListener("click", addBatch);
  bindTimeframeControls();
}

async function addBatch() {
  await api("/inventory/batches", {
    method: "POST",
    body: {
      product_id: document.querySelector("#batchProduct").value,
      supplier_id: document.querySelector("#batchSupplier").value || null,
      quantity: Number(document.querySelector("#batchQuantity").value || 0),
      warehouse_location: document.querySelector("#batchWarehouse").value.trim() || "main",
      quality_grade: document.querySelector("#batchQuality").value.trim() || null
    }
  });
  await loadData();
  fastapiState.view = "inventory";
  render();
}

function renderPurchases() {
  fastapiTitle.textContent = "Purchases";
  const filteredPurchases = fastapiState.purchases.filter((item) => dateInFilter(item.purchase_date, fastapiState.filters.purchases));
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Create purchase order</h2><span class="muted">POST /purchase-orders</span></div>
      <div class="form-grid">
        <label>Supplier<select id="purchaseSupplier">${fastapiState.suppliers.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Product<select id="purchaseProduct">${fastapiState.products.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Quantity<input id="purchaseQuantity" type="number" placeholder="1000"></label>
        <label>Price/unit<input id="purchasePrice" type="number" placeholder="180"></label>
        <label>Date<input id="purchaseDate" type="date" value="2026-06-11"></label>
        <label>Warehouse<input id="purchaseWarehouse" value="main"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Creates purchase order, item, inventory batch, and stock movement.</span><button class="primary-button" id="addPurchaseBtn" ${disabledWithout("purchases:write")}>Create purchase</button></div>
    </section>
    <section class="panel">
      <div class="toolbar"><div><h2>Purchase orders</h2><span class="muted">${filteredPurchases.length} in selected range</span></div>${timeframeControl("purchases")}</div>
    </section>
    <section class="record-grid">${filteredPurchases.map((item) => `<article class="record-card"><div class="toolbar"><strong>${item.id}</strong><span class="status-pill ${item.payment_status === "pending" ? "warn" : ""}">${item.payment_status}</span></div><span class="muted">${money(item.total_amount)} on ${item.purchase_date}, ${item.items.length} item(s)</span></article>`).join("") || "<p class=\"muted\">No purchase orders in this time frame.</p>"}</section>
  `;
  document.querySelector("#addPurchaseBtn").addEventListener("click", addPurchase);
  bindTimeframeControls();
}

async function addPurchase() {
  await api("/purchase-orders", {
    method: "POST",
    body: {
      supplier_id: document.querySelector("#purchaseSupplier").value,
      purchase_date: document.querySelector("#purchaseDate").value,
      payment_status: "pending",
      transport_status: "warehouse",
      items: [
        {
          product_id: document.querySelector("#purchaseProduct").value,
          quantity: Number(document.querySelector("#purchaseQuantity").value || 0),
          price_per_unit: Number(document.querySelector("#purchasePrice").value || 0),
          warehouse_location: document.querySelector("#purchaseWarehouse").value.trim() || "main"
        }
      ]
    }
  });
  await loadData();
  fastapiState.view = "purchases";
  render();
}

function renderSales() {
  fastapiTitle.textContent = "Sales";
  const filteredSales = fastapiState.salesOrders.filter((item) => dateInFilter(item.order_date, fastapiState.filters.sales));
  fastapiView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Create sales order</h2><span class="muted">POST /sales-orders</span></div>
      <div class="form-grid">
        <label>Customer<select id="salesCustomer">${fastapiState.customers.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Product<select id="salesProduct">${fastapiState.products.map((item) => `<option value="${item.id}">${item.name}</option>`).join("")}</select></label>
        <label>Quantity<input id="salesQuantity" type="number" placeholder="100"></label>
        <label>Price/unit<input id="salesPrice" type="number" placeholder="185"></label>
        <label>Date<input id="salesDate" type="date" value="2026-06-12"></label>
        <label>Payment<select id="salesPayment"><option>pending</option><option>paid</option><option>partial</option></select></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Creating an order checks stock and reserves inventory.</span><button class="primary-button" id="addSalesBtn" ${disabledWithout("sales:write")}>Create sale</button></div>
    </section>
    <section class="panel">
      <div class="toolbar"><div><h2>Sales orders</h2><span class="muted">${filteredSales.length} in selected range</span></div>${timeframeControl("sales")}</div>
    </section>
    <section class="record-grid">
      ${filteredSales.map((item) => `
        <article class="record-card">
          <div class="toolbar">
            <strong>${item.id}</strong>
            <div class="topbar-actions">
              <span class="status-pill ${item.dispatch_status === "reserved" ? "warn" : ""}">${item.dispatch_status}</span>
              <span class="status-pill ${item.payment_status === "paid" ? "" : "warn"}">payment ${item.payment_status}</span>
            </div>
          </div>
          <span class="muted">${money(item.total_amount)} on ${item.order_date}, ${item.items.length} item(s)</span>
          <div class="topbar-actions">
            <button class="secondary-button" data-edit-sale="${item.id}" ${disabledWithout("sales:write")}>Edit</button>
            <button class="secondary-button" data-dispatch-sale="${item.id}" ${disabledWithout("sales:dispatch", item.dispatch_status === "dispatched")}>${item.dispatch_status === "dispatched" ? "Dispatched" : "Dispatch"}</button>
            <button class="secondary-button" data-mark-paid="${item.id}" ${disabledWithout("payments:write", item.payment_status === "paid")}>${item.payment_status === "paid" ? "Paid" : "Mark paid"}</button>
          </div>
        </article>
      `).join("") || "<p class=\"muted\">No sales orders in this time frame.</p>"}
    </section>
  `;
  document.querySelector("#addSalesBtn").addEventListener("click", addSale);
  bindTimeframeControls();
  document.querySelectorAll("[data-edit-sale]").forEach((button) => {
    button.addEventListener("click", () => editSale(button.dataset.editSale));
  });
  document.querySelectorAll("[data-dispatch-sale]").forEach((button) => {
    button.addEventListener("click", () => dispatchSale(button.dataset.dispatchSale));
  });
  document.querySelectorAll("[data-mark-paid]").forEach((button) => {
    button.addEventListener("click", () => markSalePaid(button.dataset.markPaid));
  });
}

async function addSale() {
  await api("/sales-orders", {
    method: "POST",
    body: {
      customer_id: document.querySelector("#salesCustomer").value,
      order_date: document.querySelector("#salesDate").value,
      payment_status: document.querySelector("#salesPayment").value,
      items: [
        {
          product_id: document.querySelector("#salesProduct").value,
          quantity: Number(document.querySelector("#salesQuantity").value || 0),
          price_per_unit: Number(document.querySelector("#salesPrice").value || 0)
        }
      ]
    }
  });
  await loadData();
  fastapiState.view = "sales";
  render();
}

async function editSale(orderId) {
  const order = fastapiState.salesOrders.find((item) => item.id === orderId);
  if (!order) return;
  const firstItem = order.items[0];
  const fields = [
    { name: "order_date", label: "Order date", type: "date", value: order.order_date },
    { name: "payment_status", label: "Payment status", type: "select", value: order.payment_status, options: ["pending", "partial", "paid"].map((status) => ({ value: status, label: status })) }
  ];
  if (firstItem && order.dispatch_status !== "dispatched") {
    fields.push(
      { name: "quantity", label: "Quantity", type: "number", value: firstItem.quantity },
      { name: "price_per_unit", label: "Price per unit", type: "number", value: firstItem.price_per_unit }
    );
  }

  openEditModal({
    title: "Edit sales order",
    hint: order.dispatch_status === "dispatched" ? "Dispatched orders lock quantity. You can update date and payment only." : "Changing quantity will update reserved inventory.",
    fields,
    onSubmit: async () => {
      const body = {
        order_date: fieldValue("order_date"),
        payment_status: fieldValue("payment_status")
      };
      if (firstItem && order.dispatch_status !== "dispatched") {
        body.items = [{
          id: firstItem.id,
          quantity: Number(fieldValue("quantity") || 0),
          price_per_unit: Number(fieldValue("price_per_unit") || 0)
        }];
      }
      await api(`/sales-orders/${orderId}`, {
        method: "PATCH",
        body
      });
      await loadData();
      fastapiState.view = "sales";
      render();
    }
  });
}

async function dispatchSale(orderId) {
  await api(`/sales-orders/${orderId}/dispatch`, { method: "POST" });
  await loadData();
  fastapiState.view = "sales";
  render();
}

async function markSalePaid(orderId) {
  await api(`/sales-orders/${orderId}/payment`, {
    method: "PATCH",
    body: { payment_status: "paid" }
  });
  await loadData();
  fastapiState.view = "sales";
  render();
}

function partyOptions(type) {
  const source = type === "supplier" ? fastapiState.suppliers : fastapiState.customers;
  return source.map((item) => `<option value="${item.id}">${item.name}</option>`).join("");
}

function partyName(type, id) {
  const source = type === "supplier" ? fastapiState.suppliers : fastapiState.customers;
  return source.find((item) => item.id === id)?.name || id;
}

function customerCheckboxes(name, selectedIds = []) {
  const selected = new Set(selectedIds);
  return fastapiState.customers.map((customer) => `
    <label>
      <input type="checkbox" name="${name}" value="${customer.id}" ${selected.has(customer.id) ? "checked" : ""}>
      <span>${customer.name}${customer.phone ? `, ${customer.phone}` : ""}</span>
    </label>
  `).join("");
}

function customerGroups() {
  const managedGroups = fastapiState.customerGroups.filter((group) => group.is_active).map((group) => group.name);
  const customerBackfillGroups = fastapiState.customers.map((customer) => customer.customer_group || "general").filter(Boolean);
  const groups = [...managedGroups, ...customerBackfillGroups];
  return Array.from(new Set(groups.length ? groups : ["general"]));
}

function customerGroupOptions(selectedGroup = "") {
  const groups = customerGroups();
  return groups.map((group) => `<option value="${group}" ${group === selectedGroup ? "selected" : ""}>${group}</option>`).join("");
}

function selectedNotificationCustomerIds() {
  return Array.from(document.querySelectorAll("[name='notificationCustomers']:checked")).map((item) => item.value);
}

function updateRecipientPickerVisibility() {
  const picker = document.querySelector("#notificationRecipientPicker");
  const groupPicker = document.querySelector("#notificationGroupPicker");
  const count = document.querySelector("#notificationRecipientCount");
  const audience = document.querySelector("#notificationAudience")?.value;
  if (!picker || !count) return;
  picker.hidden = audience !== "selected_customers";
  if (groupPicker) groupPicker.hidden = audience !== "customer_group";
  count.textContent = `${selectedNotificationCustomerIds().length} selected`;
}

function customerById(customerId) {
  return fastapiState.customers.find((customer) => customer.id === customerId);
}

function normalizedPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

function notificationSendLinks(notification) {
  if (!["whatsapp", "sms"].includes(notification.channel)) return "";
  const recipients = (notification.recipient_customer_ids || [])
    .map((customerId) => customerById(customerId))
    .filter(Boolean);
  if (!recipients.length) {
    return `<p class="muted">Save recipients before sending through ${notification.channel}.</p>`;
  }
  const message = encodeURIComponent(notification.message);
  return `
    <div class="send-link-grid">
      ${recipients.map((customer) => {
        const phone = normalizedPhone(customer.phone);
        if (!phone) return `<span class="send-link-disabled">${customer.name}: no phone</span>`;
        const href = notification.channel === "whatsapp"
          ? `https://wa.me/${phone}?text=${message}`
          : `sms:+${phone}?&body=${message}`;
        const label = notification.channel === "whatsapp" ? "WhatsApp" : "SMS";
        return `<a class="secondary-button send-link" href="${href}" target="_blank" rel="noopener">${label}: ${customer.name}</a>`;
      }).join("")}
    </div>
  `;
}

function notificationTemplateOptions() {
  const activeTemplates = fastapiState.notificationTemplates.filter((template) => template.is_active);
  return `<option value="">Choose template</option>${activeTemplates.map((template) => `<option value="${template.id}">${template.name}</option>`).join("")}`;
}

async function previewTemplateBody(body) {
  const sampleCustomer = fastapiState.customers[0];
  return api("/notifications/templates/preview", {
    method: "POST",
    body: { body, customer_id: sampleCustomer?.id || null }
  });
}

function renderPayments() {
  fastapiTitle.textContent = "Payments";
  const filteredPayments = fastapiState.payments.filter((item) => dateInFilter(item.due_date || item.created_at?.slice(0, 10), fastapiState.filters.payments));
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Total due", money(fastapiState.paymentSummary?.total_due || 0), "Ledger amount")}
      ${metric("Paid", money(fastapiState.paymentSummary?.total_paid || 0), "Collected or paid out")}
      ${metric("Pending", money(fastapiState.paymentSummary?.total_pending || 0), "Needs follow-up")}
      ${metric("Overdue", fastapiState.paymentSummary?.overdue_count || 0, "Past due date")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Add payment</h2><span class="muted">POST /payments</span></div>
      <div class="form-grid">
        <label>Party type<select id="paymentPartyType"><option value="customer">customer</option><option value="supplier">supplier</option></select></label>
        <label>Party<select id="paymentParty">${partyOptions("customer")}</select></label>
        <label>Amount due<input id="paymentDue" type="number" placeholder="100000"></label>
        <label>Amount paid<input id="paymentPaid" type="number" placeholder="0"></label>
        <label>Due date<input id="paymentDueDate" type="date" value="2026-06-12"></label>
        <label>Mode<select id="paymentMode"><option>bank_transfer</option><option>upi</option><option>cash</option><option>cheque</option></select></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Status is calculated unless edited later.</span><button class="primary-button" id="addPaymentBtn" ${disabledWithout("payments:write")}>Add payment</button></div>
    </section>
    <section class="panel">
      <div class="toolbar"><div><h2>Payment ledger</h2><span class="muted">${filteredPayments.length} in selected range</span></div>${timeframeControl("payments")}</div>
    </section>
    <section class="record-grid">
      ${filteredPayments.map((item) => `
        <article class="record-card">
          <div class="toolbar"><strong>${partyName(item.party_type, item.party_id)}</strong><span class="status-pill ${item.status === "paid" ? "" : "warn"}">${item.status}</span></div>
          <span class="muted">${item.party_type}, due ${money(item.amount_due)}, paid ${money(item.amount_paid)}, due date ${item.due_date || "not set"}</span>
          <div class="topbar-actions">
            <button class="secondary-button" data-edit-payment="${item.id}" ${disabledWithout("payments:write")}>Edit</button>
            <button class="secondary-button" data-pay-payment="${item.id}" ${disabledWithout("payments:write", item.status === "paid")}>${item.status === "paid" ? "Paid" : "Mark paid"}</button>
            <button class="secondary-button" data-delete-payment="${item.id}" ${disabledWithout("payments:write")}>Delete</button>
          </div>
        </article>
      `).join("") || "<p class=\"muted\">No payments in this time frame.</p>"}
    </section>
  `;
  document.querySelector("#paymentPartyType").addEventListener("change", (event) => {
    document.querySelector("#paymentParty").innerHTML = partyOptions(event.target.value);
  });
  document.querySelector("#addPaymentBtn").addEventListener("click", addPayment);
  document.querySelectorAll("[data-edit-payment]").forEach((button) => button.addEventListener("click", () => editPayment(button.dataset.editPayment)));
  document.querySelectorAll("[data-pay-payment]").forEach((button) => button.addEventListener("click", () => markPaymentPaid(button.dataset.payPayment)));
  document.querySelectorAll("[data-delete-payment]").forEach((button) => button.addEventListener("click", () => deletePayment(button.dataset.deletePayment)));
  bindTimeframeControls();
}

async function addPayment() {
  await api("/payments", {
    method: "POST",
    body: {
      party_type: document.querySelector("#paymentPartyType").value,
      party_id: document.querySelector("#paymentParty").value,
      amount_due: Number(document.querySelector("#paymentDue").value || 0),
      amount_paid: Number(document.querySelector("#paymentPaid").value || 0),
      due_date: document.querySelector("#paymentDueDate").value || null,
      payment_mode: document.querySelector("#paymentMode").value
    }
  });
  await loadData();
  fastapiState.view = "payments";
  render();
}

async function editPayment(paymentId) {
  const payment = fastapiState.payments.find((item) => item.id === paymentId);
  if (!payment) return;
  openEditModal({
    title: "Edit payment",
    fields: [
      { name: "amount_due", label: "Amount due", type: "number", value: payment.amount_due },
      { name: "amount_paid", label: "Amount paid", type: "number", value: payment.amount_paid },
      { name: "due_date", label: "Due date", type: "date", value: payment.due_date || "" },
      { name: "payment_mode", label: "Payment mode", value: payment.payment_mode || "" },
      { name: "status", label: "Status", type: "select", value: payment.status, options: ["pending", "partial", "paid", "overdue"].map((status) => ({ value: status, label: status })) }
    ],
    onSubmit: async () => {
      await api(`/payments/${paymentId}`, {
        method: "PATCH",
        body: {
          amount_due: Number(fieldValue("amount_due") || 0),
          amount_paid: Number(fieldValue("amount_paid") || 0),
          due_date: fieldValue("due_date") || null,
          payment_mode: fieldValue("payment_mode"),
          status: fieldValue("status")
        }
      });
      await loadData();
      fastapiState.view = "payments";
      render();
    }
  });
}

async function markPaymentPaid(paymentId) {
  const payment = fastapiState.payments.find((item) => item.id === paymentId);
  if (!payment) return;
  await api(`/payments/${paymentId}`, {
    method: "PATCH",
    body: { amount_paid: Number(payment.amount_due), status: "paid" }
  });
  await loadData();
  fastapiState.view = "payments";
  render();
}

async function deletePayment(paymentId) {
  if (!confirm("Delete this payment record?")) return;
  await api(`/payments/${paymentId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "payments";
  render();
}

function roleOptions(selected = "") {
  return fastapiState.teamRoles.map((role) => `<option value="${role.key}" ${role.key === selected ? "selected" : ""}>${role.name}</option>`).join("");
}

function rolePermissionsText(roleKey) {
  const role = fastapiState.teamRoles.find((item) => item.key === roleKey);
  if (!role) return "";
  return role.permissions.includes("*") ? "All permissions" : role.permissions.join(", ");
}

function renderTeam() {
  fastapiTitle.textContent = "Team";
  const activeMembers = fastapiState.teamMembers.filter((item) => !item.disabled_at);
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Members", fastapiState.teamMembers.length, "Tenant accounts")}
      ${metric("Active", activeMembers.length, "Can log in")}
      ${metric("Roles", fastapiState.teamRoles.length, "Assignable roles")}
      ${metric("Managers", fastapiState.teamMembers.filter((item) => item.role_key === "manager" && !item.disabled_at).length, "Can manage team")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Change password</h2><span class="muted">POST /auth/change-password</span></div>
      <div class="form-grid">
        <label>Current password<input id="currentPassword" type="password" required></label>
        <label>New password<input id="newPassword" type="password" minlength="8" required></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted" id="changePasswordHint">Updates the password for ${fastapiState.user?.email || "current user"}.</span><button class="primary-button" id="changePasswordBtn">Change password</button></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>MFA</h2><span class="status-pill ${fastapiState.user?.mfa_enabled ? "" : "warn"}">${fastapiState.user?.mfa_enabled ? "enabled" : "off"}</span></div>
      <div class="form-grid">
        <label class="full-span">Authenticator setup<input id="mfaSetupUri" readonly value="${fastapiState.mfaSetup?.provisioning_uri || ""}" placeholder="Start setup to generate an authenticator URI"></label>
        <label>Code<input id="mfaCode" inputmode="numeric" maxlength="6" placeholder="123456"></label>
        <label>Current password<input id="mfaCurrentPassword" type="password" placeholder="Required to disable"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;">
        <span class="muted" id="mfaHint">${fastapiState.mfaSetup?.secret ? `Secret: ${fastapiState.mfaSetup.secret}` : "Use an authenticator app to protect logins."}</span>
        <div class="topbar-actions">
          <button class="secondary-button" id="setupMfaBtn">Start setup</button>
          <button class="primary-button" id="confirmMfaBtn">Confirm</button>
          <button class="secondary-button" id="disableMfaBtn">Disable</button>
        </div>
      </div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Add employee</h2><span class="muted">POST /team/members</span></div>
      <div class="form-grid">
        <label>Name<input id="teamName" placeholder="Employee name" required></label>
        <label>Email<input id="teamEmail" type="email" placeholder="employee@example.com" required></label>
        <label>Phone<input id="teamPhone" type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="9876543210" title="Enter a valid 10 digit mobile number"></label>
        <label>Password<input id="teamPassword" type="password" minlength="10" value="password123" required></label>
        <label>Role<select id="teamRole">${roleOptions("staff")}</select></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Employee can use the login form after creation.</span><button class="primary-button" id="addTeamMemberBtn" ${disabledWithout("team:manage")}>Add employee</button></div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${fastapiState.teamMembers.map((item) => `
          <tr>
            <td><strong>${item.name}</strong></td>
            <td>${item.email || ""}<br><span class="muted">${item.phone || ""}</span></td>
            <td>${item.role_name}<br><span class="muted">${rolePermissionsText(item.role_key)}</span></td>
            <td><span class="status-pill ${item.disabled_at ? "warn" : ""}">${item.disabled_at ? "disabled" : item.invitation_status}</span></td>
            <td>
              <button class="secondary-button" data-edit-team-role="${item.id}" ${disabledWithout("team:manage")}>Change role</button>
              <button class="secondary-button" data-disable-team-member="${item.id}" ${disabledWithout("team:manage", Boolean(item.disabled_at) || item.user_id === fastapiState.user?.id)}>${item.disabled_at ? "Disabled" : "Disable"}</button>
            </td>
          </tr>
        `).join("")}</tbody>
      </table>
    </section>
    <section class="record-grid">
      ${fastapiState.teamRoles.map((role) => `<article class="record-card"><strong>${role.name}</strong><span class="muted">${rolePermissionsText(role.key)}</span></article>`).join("")}
    </section>
  `;
  document.querySelector("#changePasswordBtn").addEventListener("click", changePassword);
  document.querySelector("#setupMfaBtn").addEventListener("click", setupMfa);
  document.querySelector("#confirmMfaBtn").addEventListener("click", confirmMfa);
  document.querySelector("#disableMfaBtn").addEventListener("click", disableMfa);
  document.querySelector("#addTeamMemberBtn").addEventListener("click", addTeamMember);
  document.querySelectorAll("[data-edit-team-role]").forEach((button) => button.addEventListener("click", () => editTeamRole(button.dataset.editTeamRole)));
  document.querySelectorAll("[data-disable-team-member]").forEach((button) => button.addEventListener("click", () => disableTeamMember(button.dataset.disableTeamMember)));
}

async function changePassword() {
  if (!validateElements(["#currentPassword", "#newPassword"])) return;
  const payload = await api("/auth/change-password", {
    method: "POST",
    body: {
      current_password: document.querySelector("#currentPassword").value,
      new_password: document.querySelector("#newPassword").value
    }
  });
  document.querySelector("#changePasswordHint").textContent = payload.message;
  document.querySelector("#currentPassword").value = "";
  document.querySelector("#newPassword").value = "";
}

async function setupMfa() {
  fastapiState.mfaSetup = await api("/auth/mfa/setup", { method: "POST" });
  fastapiState.view = "team";
  render();
}

async function confirmMfa() {
  const payload = await api("/auth/mfa/confirm", {
    method: "POST",
    body: { code: document.querySelector("#mfaCode").value.trim() }
  });
  fastapiState.mfaSetup = null;
  await loadData();
  fastapiState.view = "team";
  render();
  alert(`Save these recovery codes now:\n\n${payload.recovery_codes.join("\n")}`);
}

async function disableMfa() {
  await api("/auth/mfa/disable", {
    method: "POST",
    body: {
      current_password: document.querySelector("#mfaCurrentPassword").value,
      code: document.querySelector("#mfaCode").value.trim() || null
    }
  });
  fastapiState.mfaSetup = null;
  await loadData();
  fastapiState.view = "team";
  render();
}

async function addTeamMember() {
  if (!validateElements(["#teamName", "#teamEmail", "#teamPhone", "#teamPassword"])) return;
  await api("/team/members", {
    method: "POST",
    body: {
      name: document.querySelector("#teamName").value.trim(),
      email: document.querySelector("#teamEmail").value.trim(),
      phone: document.querySelector("#teamPhone").value.trim() || null,
      password: document.querySelector("#teamPassword").value,
      role_key: document.querySelector("#teamRole").value
    }
  });
  await loadData();
  fastapiState.view = "team";
  render();
}

function editTeamRole(memberId) {
  const member = fastapiState.teamMembers.find((item) => item.id === memberId);
  if (!member) return;
  openEditModal({
    title: "Change role",
    fields: [
      { name: "role_key", label: "Role", type: "select", value: member.role_key, options: fastapiState.teamRoles.map((role) => ({ value: role.key, label: role.name })) }
    ],
    onSubmit: async () => {
      await api(`/team/members/${memberId}/role`, {
        method: "PATCH",
        body: { role_key: fieldValue("role_key") }
      });
      await loadData();
      fastapiState.view = "team";
      render();
    }
  });
}

async function disableTeamMember(memberId) {
  await api(`/team/members/${memberId}/disable`, { method: "PATCH" });
  await loadData();
  fastapiState.view = "team";
  render();
}

function auditEntityOptions() {
  const entities = Object.keys(fastapiState.auditSummary?.by_entity_type || {}).sort();
  return `<option value="">All entities</option>${entities.map((entity) => `<option value="${entity}" ${fastapiState.auditFilters.entityType === entity ? "selected" : ""}>${entity}</option>`).join("")}`;
}

function renderAuditLogs() {
  fastapiTitle.textContent = "Audit log";
  if (!can("audit:read")) {
    fastapiView.innerHTML = `
      <section class="panel">
        <div class="panel-head"><h2>Audit log</h2><span class="status-pill warn">Restricted</span></div>
        <p class="summary-text">Your role does not have permission to view audit activity.</p>
      </section>
    `;
    return;
  }
  const byEntity = fastapiState.auditSummary?.by_entity_type || {};
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Audit events", fastapiState.auditSummary?.total || 0, "All recorded tenant activity")}
      ${metric("Entity types", Object.keys(byEntity).length, "Tracked record categories")}
      ${metric("Shown", fastapiState.auditLogs.length, "Current filter result")}
      ${metric("Latest", fastapiState.auditLogs[0]?.created_at?.slice(0, 10) || "None", "Most recent event")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Filters</h2><span class="muted">GET /audit-logs</span></div>
      <div class="form-grid">
        <label>Action contains<input id="auditActionFilter" value="${fastapiState.auditFilters.action}" placeholder="Created, Updated, Imported"></label>
        <label>Entity<select id="auditEntityFilter">${auditEntityOptions()}</select></label>
        <label>From<input id="auditDateFrom" type="date" value="${fastapiState.auditFilters.dateFrom}"></label>
        <label>To<input id="auditDateTo" type="date" value="${fastapiState.auditFilters.dateTo}"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;">
        <span class="muted">Owners and managers can review tenant-scoped changes.</span>
        <div class="topbar-actions">
          <button class="secondary-button" id="downloadTenantBackupBtn" ${disabledWithout("backup:export")}>Download backup</button>
          <button class="secondary-button" id="clearAuditFiltersBtn">Clear</button>
          <button class="primary-button" id="applyAuditFiltersBtn">Apply filters</button>
        </div>
      </div>
    </section>
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Activity</h2><span class="muted">${fastapiState.auditLogs.length} event(s)</span></div>
        <div class="timeline">
          ${fastapiState.auditLogs.map((item) => `
            <article>
              <strong>${item.action}</strong>
              <span>${item.actor_name || item.actor_email || "System"} on ${item.entity_type || "record"}</span>
              <small>${item.created_at.replace("T", " ").slice(0, 16)}${item.entity_id ? ` - ${item.entity_id}` : ""}</small>
            </article>
          `).join("") || "<p class=\"muted\">No audit events match these filters.</p>"}
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>By entity</h2><span class="muted">Summary</span></div>
        <div class="record-grid">
          ${Object.entries(byEntity).sort((a, b) => b[1] - a[1]).map(([entity, count]) => `<article class="record-card"><strong>${entity}</strong><span class="muted">${count} event(s)</span></article>`).join("") || "<p class=\"muted\">No summary yet.</p>"}
        </div>
      </div>
    </section>
  `;
  document.querySelector("#applyAuditFiltersBtn").addEventListener("click", applyAuditFilters);
  document.querySelector("#clearAuditFiltersBtn").addEventListener("click", clearAuditFilters);
  document.querySelector("#downloadTenantBackupBtn").addEventListener("click", downloadTenantBackup);
}

async function applyAuditFilters() {
  fastapiState.auditFilters = {
    action: document.querySelector("#auditActionFilter").value.trim(),
    entityType: document.querySelector("#auditEntityFilter").value,
    dateFrom: document.querySelector("#auditDateFrom").value,
    dateTo: document.querySelector("#auditDateTo").value
  };
  await loadAuditLogs();
  fastapiState.view = "audit";
  render();
}

async function clearAuditFilters() {
  fastapiState.auditFilters = { action: "", entityType: "", dateFrom: "", dateTo: "" };
  await loadAuditLogs();
  fastapiState.view = "audit";
  render();
}

async function downloadTenantBackup() {
  const blob = await apiDownload("/backups/tenant");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fastapiState.tenantContext.tenant.slug}-backup.json`;
  link.click();
  URL.revokeObjectURL(url);
  await loadAuditLogs();
  fastapiState.view = "audit";
  render();
}

function renderNotifications() {
  fastapiTitle.textContent = "Notifications";
  const filteredNotifications = fastapiState.notifications.filter((item) => dateInFilter(item.created_at?.slice(0, 10), fastapiState.filters.notifications));
  const latestInsight = fastapiState.aiInsights[0];
  fastapiView.innerHTML = `
    <section class="metrics-grid">
      ${metric("AI drafts", fastapiState.aiInsights.length, "Generated from tenant data")}
      ${metric("Drafts", fastapiState.notifications.filter((item) => item.status === "draft").length, "Editable before queue")}
      ${metric("Approved", fastapiState.notifications.filter((item) => item.status === "approved").length, "Ready to queue")}
      ${metric("Queued", fastapiState.notifications.filter((item) => item.status === "queued").length, "Ready for provider")}
      ${metric("Templates", fastapiState.notificationTemplates.filter((item) => item.is_active).length, "Reusable message formats")}
    </section>
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>AI message generator</h2><span class="muted">POST /notifications/ai/generate</span></div>
        <div class="form-grid">
          <label>Message type
            <select id="aiMessageType">
              <option value="price_message">Daily price message</option>
              <option value="payment_reminder">Payment reminder</option>
              <option value="low_stock_alert">Low stock alert</option>
              <option value="business_summary">Business summary</option>
            </select>
          </label>
          <label>Channel
            <select id="notificationChannel">
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
              <option value="in_app">In-app</option>
            </select>
          </label>
          <label>Audience
            <select id="notificationAudience">
              <option value="all_customers">All customers</option>
              <option value="selected_customers">Selected customers</option>
              <option value="customer_group">Customer group</option>
              <option value="staff">Staff</option>
            </select>
          </label>
          <label id="notificationGroupPicker" hidden>Group
            <select id="notificationCustomerGroup">
              ${customerGroupOptions()}
            </select>
          </label>
          <label>Template
            <select id="notificationTemplate">
              ${notificationTemplateOptions()}
            </select>
          </label>
          <label class="full-span">Message<textarea id="notificationMessage" rows="7" placeholder="Generate an AI draft, then edit it before saving.">${latestInsight?.generated_text || ""}</textarea></label>
          <fieldset id="notificationRecipientPicker" class="full-span checkbox-group" hidden>
            <legend>Selected customers <span id="notificationRecipientCount" class="muted">0 selected</span></legend>
            ${customerCheckboxes("notificationCustomers")}
          </fieldset>
        </div>
        <div class="toolbar" style="margin-top: 12px;">
          <span class="muted" id="templatePreviewHint">Templates support {customer_name}, {business_name}, {latest_product}, {latest_price}, {due_amount}, and {due_date}.</span>
          <div class="topbar-actions">
            <button class="secondary-button" id="generateAiBtn" ${disabledWithout("notifications:write")}>Generate</button>
            <button class="secondary-button" id="applyTemplateBtn" ${disabledWithout("notifications:write")}>Apply template</button>
            <button class="secondary-button" id="saveTemplateBtn" ${disabledWithout("notifications:write")}>Save as template</button>
            <button class="primary-button" id="saveNotificationBtn" ${disabledWithout("notifications:write")}>Save draft</button>
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Recent AI insights</h2><span class="muted">GET /notifications/ai/insights</span></div>
        <div class="record-grid">${fastapiState.aiInsights.slice(0, 4).map((item) => `<article class="record-card"><div class="toolbar"><strong>${item.insight_type.replaceAll("_", " ")}</strong><span class="status-pill">${item.created_at.slice(0, 10)}</span></div><span class="muted">${item.generated_text}</span></article>`).join("") || "<p class=\"muted\">No AI messages generated yet.</p>"}</div>
      </div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Template library</h2><span class="muted">Reusable tenant messages</span></div>
      <div class="record-grid">
        ${fastapiState.notificationTemplates.slice(0, 6).map((template) => `
          <article class="record-card">
            <div class="toolbar"><strong>${template.name}</strong><span class="status-pill ${template.is_active ? "" : "warn"}">${template.is_active ? template.template_type : "archived"}</span></div>
            <span class="muted">${template.channel}</span>
            <p class="summary-text">${template.body}</p>
            <div class="topbar-actions">
              <button class="secondary-button" data-edit-template="${template.id}" ${disabledWithout("notifications:write")}>Edit</button>
              <button class="secondary-button" data-archive-template="${template.id}" ${disabledWithout("notifications:write", !template.is_active)}>Archive</button>
            </div>
          </article>
        `).join("") || "<p class=\"muted\">No templates saved yet.</p>"}
      </div>
    </section>
    <section class="panel">
      <div class="toolbar"><div><h2>Notification history</h2><span class="muted">${filteredNotifications.length} in selected range</span></div>${timeframeControl("notifications")}</div>
    </section>
    <section class="record-grid">
      ${filteredNotifications.map((item) => `
        <article class="record-card">
          <div class="toolbar"><strong>${item.channel} - ${item.audience.replaceAll("_", " ")}</strong><span class="status-pill ${["approved", "queued", "sent"].includes(item.status) ? "" : "warn"}">${item.status}</span></div>
          <span class="muted">${item.created_at.slice(0, 10)}, ${item.recipient_count || 0} recipient(s)</span>
          <p class="summary-text">${item.message}</p>
          ${notificationSendLinks(item)}
          <div class="topbar-actions">
            <button class="secondary-button" data-edit-notification="${item.id}" ${disabledWithout("notifications:write")}>Edit</button>
            <button class="secondary-button" data-copy-notification="${item.id}">Copy message</button>
            <button class="secondary-button" data-approve-notification="${item.id}" ${disabledWithout("notifications:approve", item.status !== "draft")}>${item.status === "draft" ? "Approve" : "Approved"}</button>
            <button class="secondary-button" data-queue-notification="${item.id}" ${disabledWithout("notifications:send", item.status !== "approved")}>${item.status === "queued" || item.status === "sent" ? "Queued" : "Queue"}</button>
            <button class="secondary-button" data-send-notification="${item.id}" ${disabledWithout("notifications:send", !["approved", "queued"].includes(item.status))}>${item.status === "sent" ? "Sent" : "Mark sent"}</button>
          </div>
        </article>
      `).join("") || "<p class=\"muted\">No notifications in this time frame.</p>"}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Delivery logs</h2><span class="muted">${fastapiState.notificationLogs.length} log entries</span></div>
      <div class="record-grid">${fastapiState.notificationLogs.slice(0, 6).map((item) => `<article class="record-card"><div class="toolbar"><strong>${item.channel}</strong><span class="status-pill">${item.delivery_status}</span></div><span class="muted">${item.sent_at || item.created_at}</span></article>`).join("") || "<p class=\"muted\">No delivery logs yet.</p>"}</div>
    </section>
  `;
  document.querySelector("#generateAiBtn").addEventListener("click", generateAiMessage);
  document.querySelector("#applyTemplateBtn").addEventListener("click", applyNotificationTemplate);
  document.querySelector("#saveTemplateBtn").addEventListener("click", saveCurrentMessageAsTemplate);
  document.querySelector("#saveNotificationBtn").addEventListener("click", saveNotificationDraft);
  document.querySelector("#notificationAudience").addEventListener("change", updateRecipientPickerVisibility);
  document.querySelectorAll("[name='notificationCustomers']").forEach((checkbox) => checkbox.addEventListener("change", updateRecipientPickerVisibility));
  document.querySelectorAll("[data-edit-notification]").forEach((button) => button.addEventListener("click", () => editNotification(button.dataset.editNotification)));
  document.querySelectorAll("[data-copy-notification]").forEach((button) => button.addEventListener("click", () => copyNotificationMessage(button.dataset.copyNotification)));
  document.querySelectorAll("[data-approve-notification]").forEach((button) => button.addEventListener("click", () => approveNotification(button.dataset.approveNotification)));
  document.querySelectorAll("[data-queue-notification]").forEach((button) => button.addEventListener("click", () => queueNotification(button.dataset.queueNotification)));
  document.querySelectorAll("[data-send-notification]").forEach((button) => button.addEventListener("click", () => markNotificationSent(button.dataset.sendNotification)));
  document.querySelectorAll("[data-edit-template]").forEach((button) => button.addEventListener("click", () => editNotificationTemplate(button.dataset.editTemplate)));
  document.querySelectorAll("[data-archive-template]").forEach((button) => button.addEventListener("click", () => archiveNotificationTemplate(button.dataset.archiveTemplate)));
  bindTimeframeControls();
  updateRecipientPickerVisibility();
}

async function generateAiMessage() {
  const insight = await api("/notifications/ai/generate", {
    method: "POST",
    body: { insight_type: document.querySelector("#aiMessageType").value }
  });
  await loadData();
  fastapiState.view = "notifications";
  render();
  const messageBox = document.querySelector("#notificationMessage");
  if (messageBox) messageBox.value = insight.generated_text;
}

async function applyNotificationTemplate() {
  const templateId = document.querySelector("#notificationTemplate").value;
  const template = fastapiState.notificationTemplates.find((item) => item.id === templateId);
  if (!template) return;
  const preview = await previewTemplateBody(template.body);
  document.querySelector("#notificationChannel").value = template.channel;
  document.querySelector("#notificationMessage").value = preview.rendered_message;
  document.querySelector("#templatePreviewHint").textContent = `Preview applied using sample data. Variables: ${Object.keys(preview.variables).join(", ")}`;
}

async function saveCurrentMessageAsTemplate() {
  const body = document.querySelector("#notificationMessage").value.trim();
  if (!body) return;
  const name = prompt("Template name");
  if (!name) return;
  await api("/notifications/templates", {
    method: "POST",
    body: {
      name,
      template_type: document.querySelector("#aiMessageType").value,
      channel: document.querySelector("#notificationChannel").value,
      body
    }
  });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

function editNotificationTemplate(templateId) {
  const template = fastapiState.notificationTemplates.find((item) => item.id === templateId);
  if (!template) return;
  openEditModal({
    title: "Edit template",
    fields: [
      { name: "name", label: "Name", value: template.name },
      { name: "template_type", label: "Type", type: "select", value: template.template_type, options: ["general", "price_message", "payment_reminder", "low_stock_alert", "order_dispatch", "delivery_follow_up"].map((type) => ({ value: type, label: type.replaceAll("_", " ") })) },
      { name: "channel", label: "Channel", type: "select", value: template.channel, options: ["whatsapp", "sms", "email", "in_app"].map((channel) => ({ value: channel, label: channel })) },
      { name: "is_active", label: "Status", type: "select", value: String(template.is_active), options: [{ value: "true", label: "active" }, { value: "false", label: "archived" }] },
      { name: "body", label: "Body", type: "textarea", rows: 7, value: template.body }
    ],
    onSubmit: async () => {
      await api(`/notifications/templates/${templateId}`, {
        method: "PATCH",
        body: {
          name: fieldValue("name"),
          template_type: fieldValue("template_type"),
          channel: fieldValue("channel"),
          is_active: fieldValue("is_active") === "true",
          body: fieldValue("body")
        }
      });
      await loadData();
      fastapiState.view = "notifications";
      render();
    }
  });
}

async function archiveNotificationTemplate(templateId) {
  if (!confirm("Archive this notification template?")) return;
  await api(`/notifications/templates/${templateId}`, { method: "DELETE" });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

async function saveNotificationDraft() {
  const audience = document.querySelector("#notificationAudience").value;
  const customerGroup = document.querySelector("#notificationCustomerGroup")?.value || "";
  await api("/notifications", {
    method: "POST",
    body: {
      channel: document.querySelector("#notificationChannel").value,
      audience,
      customer_group: audience === "customer_group" ? customerGroup : null,
      message: document.querySelector("#notificationMessage").value.trim(),
      ai_insight_id: fastapiState.aiInsights[0]?.id || null,
      status: "draft",
      recipient_customer_ids: audience === "selected_customers" ? selectedNotificationCustomerIds() : []
    }
  });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

async function editNotification(notificationId) {
  const notification = fastapiState.notifications.find((item) => item.id === notificationId);
  if (!notification) return;
  openEditModal({
    title: "Edit notification",
    fields: [
      { name: "channel", label: "Channel", type: "select", value: notification.channel, options: ["whatsapp", "sms", "email", "in_app"].map((channel) => ({ value: channel, label: channel })) },
      { name: "audience", label: "Audience", type: "select", value: notification.audience, options: ["all_customers", "selected_customers", "customer_group", "staff"].map((audience) => ({ value: audience, label: audience.replaceAll("_", " ") })) },
      { name: "customer_group", label: "Customer group", type: "select", value: notification.customer_group || customerGroups()[0], options: customerGroups().map((group) => ({ value: group, label: group })) },
      { name: "status", label: "Status", type: "select", value: notification.status, options: ["draft", "approved", "queued", "sent", "failed"].map((status) => ({ value: status, label: status })) },
      { name: "message", label: "Message", type: "textarea", rows: 7, value: notification.message },
      { name: "recipient_customer_ids", label: "Selected customers", type: "checkboxGroup", values: notification.recipient_customer_ids || [], options: fastapiState.customers.map((customer) => ({ value: customer.id, label: `${customer.name}${customer.phone ? `, ${customer.phone}` : ""}` })) }
    ],
    onSubmit: async () => {
      const audience = fieldValue("audience");
      await api(`/notifications/${notificationId}`, {
        method: "PATCH",
        body: {
          channel: fieldValue("channel"),
          audience,
          customer_group: audience === "customer_group" ? fieldValue("customer_group") : null,
          status: fieldValue("status"),
          message: fieldValue("message"),
          recipient_customer_ids: audience === "selected_customers" ? fieldValues("recipient_customer_ids") : []
        }
      });
      await loadData();
      fastapiState.view = "notifications";
      render();
    }
  });
}

async function queueNotification(notificationId) {
  await api(`/notifications/${notificationId}/queue`, { method: "POST" });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

async function copyNotificationMessage(notificationId) {
  const notification = fastapiState.notifications.find((item) => item.id === notificationId);
  if (!notification) return;
  await navigator.clipboard.writeText(notification.message);
}

async function approveNotification(notificationId) {
  await api(`/notifications/${notificationId}/approve`, { method: "POST" });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

async function markNotificationSent(notificationId) {
  await api(`/notifications/${notificationId}/mark-sent`, { method: "POST" });
  await loadData();
  fastapiState.view = "notifications";
  render();
}

document.querySelectorAll("[data-fastapi-view]").forEach((button) => {
  button.addEventListener("click", () => {
    fastapiState.view = button.dataset.fastapiView;
    render();
  });
});

document.querySelector("#refreshBtn").addEventListener("click", loadData);
document.querySelector("#logoutBtn").addEventListener("click", async () => {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch (error) {
    setStatus(error.message, "bad");
  }
  fastapiState.token = "";
  fastapiState.csrfToken = "";
  loadData();
});
apiBaseInput.addEventListener("change", () => {
  fastapiState.apiBase = apiBaseInput.value.trim();
  fastapiState.csrfToken = "";
  localStorage.setItem("tradeos_fastapi_base", fastapiState.apiBase);
});
editModalCancel.addEventListener("click", closeEditModal);
editModalClose.addEventListener("click", closeEditModal);
editModal.addEventListener("click", (event) => {
  if (event.target === editModal) closeEditModal();
});
editModalForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeEditSubmit) return;
  try {
    await activeEditSubmit();
    closeEditModal();
  } catch (error) {
    editModalHint.textContent = error.message;
  }
});

loadData();
