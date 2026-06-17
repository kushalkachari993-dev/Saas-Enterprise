const state = {
  sessionUserId: "owner-kerala",
  activeTenantId: "kerala-rubber-mart",
  activeView: "dashboard",
  version: "2.0",
  auditLogs: [
    { tenantId: "kerala-rubber-mart", actor: "Anil Mathew", action: "Updated RSS-4 daily price", entity: "daily_prices", time: "2026-06-11 09:10" },
    { tenantId: "kerala-rubber-mart", actor: "Riya Joseph", action: "Created sales order SO-1050", entity: "sales_orders", time: "2026-06-11 10:25" },
    { tenantId: "hill-tea-traders", actor: "Meera Thomas", action: "Published customer price list", entity: "business_pages", time: "2026-06-11 08:40" }
  ],
  rolePermissions: {
    "Business Owner": ["Dashboard", "Team", "Customers", "Products", "Prices", "Inventory", "Orders", "Payments", "Notifications", "Reports", "Public page"],
    Manager: ["Dashboard", "Customers", "Products", "Prices", "Inventory", "Orders", "Payments", "Reports"],
    Staff: ["Dashboard", "Customers", "Products", "Prices", "Orders"],
    "Sales Executive": ["Dashboard", "Customers", "Orders", "Notifications"],
    "Warehouse Operator": ["Dashboard", "Inventory", "Purchases", "Shipments"],
    Customer: ["Public page", "Orders", "Payments"],
    "Super Admin": ["All tenants", "Plans", "Usage", "System health"]
  },
  users: [
    { id: "owner-kerala", name: "Anil Mathew", role: "Business Owner", tenantId: "kerala-rubber-mart", isSuperAdmin: false },
    { id: "staff-kerala", name: "Riya Joseph", role: "Staff", tenantId: "kerala-rubber-mart", isSuperAdmin: false },
    { id: "owner-tea", name: "Meera Thomas", role: "Business Owner", tenantId: "hill-tea-traders", isSuperAdmin: false },
    { id: "platform-admin", name: "Platform Admin", role: "Super Admin", tenantId: null, isSuperAdmin: true }
  ],
  tenants: [
    {
      id: "kerala-rubber-mart",
      name: "Kerala Rubber Mart",
      slug: "kerala-rubber-mart",
      industry: "Natural rubber trader",
      owner: "Anil Mathew",
      plan: "Pro",
      status: "Active",
      location: "Kottayam, Kerala",
      phone: "+91 98765 41020",
      whatsapp: "+91 98765 41020",
      about: "Trusted regional rubber trader supplying RSS grades, latex, scrap rubber, and sheet rubber to manufacturers and wholesalers.",
      published: true,
      customers: [
        { id: "c1", name: "Vijay Polymers", phone: "+91 90001 11223", location: "Coimbatore", type: "Wholesale", payment: "Current", preference: "WhatsApp", totalPurchase: 820000 },
        { id: "c2", name: "Malabar Tyre Works", phone: "+91 90001 55443", location: "Kozhikode", type: "Factory", payment: "Overdue", preference: "SMS", totalPurchase: 1240000 },
        { id: "c3", name: "Prime Latex Industries", phone: "+91 90001 88772", location: "Ernakulam", type: "Distributor", payment: "Pending", preference: "Email", totalPurchase: 560000 }
      ],
      products: [
        { id: "p1", name: "RSS-4", unit: "kg", defaultPrice: 185, status: "Active", stock: 12400, reserved: 2200, lowAt: 3000 },
        { id: "p2", name: "RSS-5", unit: "kg", defaultPrice: 178, status: "Active", stock: 7600, reserved: 1200, lowAt: 2500 },
        { id: "p3", name: "Latex", unit: "ton", defaultPrice: 132000, status: "Active", stock: 18, reserved: 4, lowAt: 6 },
        { id: "p4", name: "Scrap rubber", unit: "kg", defaultPrice: 96, status: "Active", stock: 1400, reserved: 320, lowAt: 2000 }
      ],
      prices: [
        { productId: "p1", date: "2026-06-10", price: 185, previous: 182 },
        { productId: "p2", date: "2026-06-10", price: 178, previous: 179 },
        { productId: "p3", date: "2026-06-10", price: 132000, previous: 130500 },
        { productId: "p4", date: "2026-06-10", price: 96, previous: 96 }
      ],
      suppliers: [
        { name: "Highrange Collections", location: "Pala", score: 91, supplied: 15600 },
        { name: "Western Estate Group", location: "Idukki", score: 87, supplied: 9800 }
      ],
      orders: [
        { id: "SO-1048", customer: "Vijay Polymers", product: "RSS-4", quantity: 1800, total: 333000, payment: "Paid", dispatch: "Dispatched", delivery: "In transit" },
        { id: "SO-1049", customer: "Malabar Tyre Works", product: "RSS-5", quantity: 2300, total: 409400, payment: "Pending", dispatch: "Packed", delivery: "Pending" },
        { id: "SO-1050", customer: "Prime Latex Industries", product: "Latex", quantity: 3, total: 396000, payment: "Overdue", dispatch: "Delayed", delivery: "Pending" }
      ],
      purchases: [
        { id: "PO-901", supplier: "Highrange Collections", product: "RSS-4", quantity: 5400, total: 939600, payment: "Partial", transport: "Warehouse" },
        { id: "PO-902", supplier: "Western Estate Group", product: "Latex", quantity: 8, total: 1016000, payment: "Pending", transport: "Quality check" }
      ],
      notifications: [
        { channel: "WhatsApp", audience: "All customers", status: "Delivered", sent: 312, failed: 4 },
        { channel: "SMS", audience: "Overdue customers", status: "Retry needed", sent: 44, failed: 6 }
      ],
      usage: { staff: 9, customers: 348, products: 12, notifications: 2180, ai: 436 }
      ,
      payments: [
        { party: "Malabar Tyre Works", type: "Customer", due: 409400, paid: 120000, dueDate: "2026-06-15", mode: "Bank transfer", status: "Overdue" },
        { party: "Prime Latex Industries", type: "Customer", due: 396000, paid: 0, dueDate: "2026-06-18", mode: "UPI", status: "Pending" },
        { party: "Western Estate Group", type: "Supplier", due: 1016000, paid: 450000, dueDate: "2026-06-20", mode: "Cheque", status: "Partial" }
      ],
      team: [
        { name: "Anil Mathew", role: "Business Owner", contact: "anil@rubbermart.example", status: "Active" },
        { name: "Riya Joseph", role: "Staff", contact: "riya@rubbermart.example", status: "Active" },
        { name: "Sabu Varghese", role: "Warehouse Operator", contact: "+91 94471 20011", status: "Active" },
        { name: "Nithin Das", role: "Sales Executive", contact: "+91 94471 30555", status: "Disabled" }
      ],
      enquiries: [
        { name: "Classic Tyre Components", product: "RSS-4", quantity: "4 ton", status: "New" },
        { name: "Vellore Rubber Goods", product: "Latex", quantity: "2 ton", status: "Quoted" }
      ]
    },
    {
      id: "hill-tea-traders",
      name: "Hill Tea Traders",
      slug: "hill-tea-traders",
      industry: "Tea wholesale",
      owner: "Meera Thomas",
      plan: "Basic",
      status: "Trial",
      location: "Munnar, Kerala",
      phone: "+91 98765 99110",
      whatsapp: "+91 98765 99110",
      about: "Wholesale tea supply desk for orthodox, CTC, green tea, and private label buyers.",
      published: false,
      customers: [
        { id: "tc1", name: "South Cafe Supply", phone: "+91 91000 77221", location: "Bengaluru", type: "Hotel chain", payment: "Current", preference: "Email", totalPurchase: 410000 },
        { id: "tc2", name: "Nilgiri Retail Stores", phone: "+91 91000 77229", location: "Ooty", type: "Retail", payment: "Pending", preference: "WhatsApp", totalPurchase: 260000 }
      ],
      products: [
        { id: "tp1", name: "CTC Dust", unit: "kg", defaultPrice: 242, status: "Active", stock: 4400, reserved: 800, lowAt: 1200 },
        { id: "tp2", name: "Orthodox Leaf", unit: "kg", defaultPrice: 310, status: "Active", stock: 1650, reserved: 220, lowAt: 900 },
        { id: "tp3", name: "Green Tea", unit: "kg", defaultPrice: 420, status: "Paused", stock: 520, reserved: 80, lowAt: 500 }
      ],
      prices: [
        { productId: "tp1", date: "2026-06-10", price: 242, previous: 239 },
        { productId: "tp2", date: "2026-06-10", price: 310, previous: 312 },
        { productId: "tp3", date: "2026-06-10", price: 420, previous: 420 }
      ],
      suppliers: [
        { name: "Top Valley Estate", location: "Munnar", score: 93, supplied: 8700 }
      ],
      orders: [
        { id: "SO-3001", customer: "South Cafe Supply", product: "CTC Dust", quantity: 700, total: 169400, payment: "Paid", dispatch: "Ready", delivery: "Pending" }
      ],
      purchases: [
        { id: "PO-220", supplier: "Top Valley Estate", product: "Orthodox Leaf", quantity: 900, total: 270000, payment: "Pending", transport: "Incoming" }
      ],
      notifications: [
        { channel: "Email", audience: "All customers", status: "Delivered", sent: 88, failed: 0 }
      ],
      usage: { staff: 4, customers: 92, products: 5, notifications: 420, ai: 74 }
      ,
      payments: [
        { party: "Nilgiri Retail Stores", type: "Customer", due: 118000, paid: 40000, dueDate: "2026-06-19", mode: "Bank transfer", status: "Pending" },
        { party: "Top Valley Estate", type: "Supplier", due: 270000, paid: 0, dueDate: "2026-06-22", mode: "Cheque", status: "Pending" }
      ],
      team: [
        { name: "Meera Thomas", role: "Business Owner", contact: "meera@hilltea.example", status: "Active" },
        { name: "Devika Raj", role: "Manager", contact: "devika@hilltea.example", status: "Active" }
      ],
      enquiries: [
        { name: "Metro Cafe Group", product: "CTC Dust", quantity: "600 kg", status: "New" }
      ]
    }
  ]
};

const STORAGE_KEY = "tradeos-v2-state";
let apiMode = false;

function loadSavedState() {
  if (location.protocol !== "file:") return;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.version === "2.0") Object.assign(state, saved);
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function saveState() {
  if (apiMode) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function resetDemo() {
  if (apiMode) {
    alert("Stop the server and delete data/db.json to fully reset API data.");
    return;
  }
  localStorage.removeItem(STORAGE_KEY);
  location.reload();
}

loadSavedState();

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "API request failed");
  return payload;
}

function applyServerState(payload) {
  Object.assign(state, payload);
  apiMode = true;
}

async function refreshFromApi(tenantId) {
  const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
  const payload = await apiRequest(`/api/bootstrap${query}`);
  applyServerState(payload);
}

const viewTitles = {
  signup: "Business signup",
  dashboard: "Dashboard",
  team: "Team and roles",
  customers: "Customer management",
  products: "Product management",
  prices: "Daily price management",
  inventory: "Inventory management",
  orders: "Sales and purchase orders",
  payments: "Payment tracking",
  notifications: "Notifications and AI messages",
  reports: "Reports",
  audit: "Audit log",
  publicPage: "Public business page",
  admin: "Super admin"
};

const appView = document.querySelector("#appView");
const viewTitle = document.querySelector("#viewTitle");
const accountSelect = document.querySelector("#accountSelect");
const tenantSelect = document.querySelector("#tenantSelect");
const tenantLock = document.querySelector("#tenantLock");

function sessionUser() {
  return state.users.find((item) => item.id === state.sessionUserId);
}

function tenant() {
  return state.tenants.find((item) => item.id === state.activeTenantId);
}

function applyTenantAccess() {
  const user = sessionUser();
  if (!user.isSuperAdmin) {
    state.activeTenantId = user.tenantId;
    if (state.activeView === "admin") state.activeView = "dashboard";
  }
}

function currency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function number(value) {
  return new Intl.NumberFormat("en-IN").format(value);
}

function productName(productId) {
  const product = tenant().products.find((item) => item.id === productId);
  return product ? product.name : "Product";
}

function statusClass(value) {
  const normalized = String(value).toLowerCase();
  if (normalized.includes("overdue") || normalized.includes("failed") || normalized.includes("delayed")) return "bad";
  if (normalized.includes("pending") || normalized.includes("trial") || normalized.includes("retry") || normalized.includes("partial")) return "warn";
  return "";
}

function audit(action, entity) {
  state.auditLogs.unshift({
    tenantId: tenant().id,
    actor: sessionUser().name,
    action,
    entity,
    time: "2026-06-11 " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })
  });
  saveState();
}

function renderShell() {
  applyTenantAccess();
  const user = sessionUser();
  accountSelect.innerHTML = state.users.map((item) => `<option value="${item.id}">${item.name} - ${item.role}</option>`).join("");
  accountSelect.value = state.sessionUserId;
  tenantSelect.innerHTML = state.tenants.map((item) => `<option value="${item.id}">${item.name}</option>`).join("");
  tenantSelect.value = state.activeTenantId;
  tenantSelect.hidden = !user.isSuperAdmin;
  tenantLock.hidden = user.isSuperAdmin;
  tenantLock.innerHTML = `<strong>${tenant().name}</strong><br><span>Tenant locked by login role</span>`;
  document.querySelectorAll(".nav-item").forEach((button) => {
    if (button.dataset.view === "admin") {
      button.hidden = !user.isSuperAdmin;
    }
    button.classList.toggle("active", button.dataset.view === state.activeView);
  });
  viewTitle.textContent = viewTitles[state.activeView];
}

function metric(label, value, detail) {
  return `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${detail}</small></article>`;
}

function aiSummary(currentTenant) {
  const sales = currentTenant.orders.reduce((sum, order) => sum + order.total, 0);
  const lowStock = currentTenant.products.filter((product) => product.stock - product.reserved < product.lowAt);
  const pendingPayments = currentTenant.orders.filter((order) => order.payment !== "Paid");
  const topProduct = currentTenant.products[0];
  return `${currentTenant.name} has ${currency(sales)} in open sales activity today. ${topProduct.name} is the lead commodity at ${currency(topProduct.defaultPrice)} per ${topProduct.unit}. ${lowStock.length ? `${lowStock.map((item) => item.name).join(", ")} need stock attention.` : "Current stock levels are healthy."} ${pendingPayments.length} order payments need follow-up, with AI reminders ready for owner approval.`;
}

function renderDashboard() {
  const currentTenant = tenant();
  const template = document.querySelector("#dashboardTemplate").content.cloneNode(true);
  const sales = currentTenant.orders.reduce((sum, order) => sum + order.total, 0);
  const inventory = currentTenant.products.reduce((sum, product) => sum + product.stock, 0);
  const pendingOrders = currentTenant.orders.filter((order) => order.delivery !== "Delivered").length;
  const pendingPayments = currentTenant.orders.filter((order) => order.payment !== "Paid").length;
  template.querySelector(".metrics-grid").innerHTML = [
    metric("Today's sales", currency(sales), `${currentTenant.orders.length} customer orders`),
    metric("Current inventory", number(inventory), "Available across products"),
    metric("Pending orders", pendingOrders, "Dispatch and delivery queue"),
    metric("Pending payments", pendingPayments, "Follow-up suggested")
  ].join("");
  template.querySelector(".summary-text").textContent = aiSummary(currentTenant);
  template.querySelector(".price-list").innerHTML = currentTenant.prices.map((price) => {
    const diff = price.price - price.previous;
    const className = diff >= 0 ? "trend-up" : "trend-down";
    const sign = diff > 0 ? "+" : "";
    return `<div class="price-row"><div><strong>${productName(price.productId)}</strong><span class="muted"> ${price.date}</span></div><strong>${currency(price.price)}</strong><span class="${className}">${sign}${currency(diff)}</span></div>`;
  }).join("");
  appView.replaceChildren(template);
}

function renderSignup() {
  appView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Create business workspace</h2><span class="status-pill">V2 flow</span></div>
        <div class="form-grid">
          <label>Owner name<input id="signupOwner" placeholder="Business owner"></label>
          <label>Business name<input id="signupBusiness" placeholder="ABC Traders"></label>
          <label>Industry<select id="signupIndustry"><option>Natural rubber trader</option><option>Tea wholesale</option><option>Warehouse</option><option>Distributor</option></select></label>
          <label>Phone<input id="signupPhone" placeholder="+91"></label>
          <label>Location<input id="signupLocation" placeholder="City, state"></label>
          <label>Plan<select id="signupPlan"><option>Free</option><option>Basic</option><option>Pro</option><option>Enterprise</option></select></label>
        </div>
        <div class="toolbar" style="margin-top: 12px;"><span class="muted">Creates tenant, owner user, team record, public page draft, and isolated data store.</span><button class="primary-button" id="createTenantBtn">Create tenant</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Workspace creation checklist</h2><span class="muted">Backend version must do this atomically</span></div>
        <div class="check-list">
          <span>Owner account registered</span>
          <span>Tenant workspace created</span>
          <span>Business role assigned</span>
          <span>Default product catalogue ready</span>
          <span>Tenant-specific public page URL reserved</span>
          <span>Audit event recorded</span>
        </div>
      </div>
    </section>
  `;
  document.querySelector("#createTenantBtn").addEventListener("click", createTenant);
}

async function createTenant() {
  const owner = document.querySelector("#signupOwner").value.trim();
  const name = document.querySelector("#signupBusiness").value.trim();
  if (!owner || !name) return;
  const payload = {
    owner,
    name,
    industry: document.querySelector("#signupIndustry").value,
    phone: document.querySelector("#signupPhone").value,
    location: document.querySelector("#signupLocation").value,
    plan: document.querySelector("#signupPlan").value
  };
  if (apiMode) {
    applyServerState(await apiRequest("/api/tenants", { method: "POST", body: payload }));
    state.activeView = "dashboard";
    route();
    return;
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const id = `${slug}-${Date.now()}`;
  const newTenant = {
    id,
    name,
    slug,
    industry: payload.industry,
    owner,
    plan: payload.plan,
    status: "Trial",
    location: payload.location || "Not set",
    phone: payload.phone || "Not set",
    whatsapp: payload.phone || "Not set",
    about: `${name} is setting up a public business page on TradeOS.`,
    published: false,
    customers: [],
    products: [],
    prices: [],
    suppliers: [],
    orders: [],
    purchases: [],
    notifications: [],
    payments: [],
    team: [{ name: owner, role: "Business Owner", contact: payload.phone || "Not set", status: "Active" }],
    enquiries: [],
    usage: { staff: 1, customers: 0, products: 0, notifications: 0, ai: 0 }
  };
  state.tenants.push(newTenant);
  state.users.push({ id: `owner-${id}`, name: owner, role: "Business Owner", tenantId: id, isSuperAdmin: false });
  state.sessionUserId = `owner-${id}`;
  state.activeTenantId = id;
  state.activeView = "dashboard";
  state.auditLogs.unshift({ tenantId: id, actor: owner, action: `Created tenant ${name}`, entity: "tenants", time: "2026-06-11 00:00" });
  saveState();
  route();
}

function renderTeam() {
  const currentTenant = tenant();
  const user = sessionUser();
  appView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Invite staff</h2><span class="muted">Role-based access control</span></div>
        <div class="form-grid">
          <label>Name<input id="teamName" placeholder="Staff member"></label>
          <label>Contact<input id="teamContact" placeholder="Email or phone"></label>
          <label>Role<select id="teamRole">${Object.keys(state.rolePermissions).filter((role) => role !== "Super Admin").map((role) => `<option>${role}</option>`).join("")}</select></label>
        </div>
        <div class="toolbar" style="margin-top: 12px;"><span class="muted">Current login: ${user.name}, ${user.role}</span><button class="primary-button" id="inviteTeamBtn">Invite user</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Role permissions</h2><span class="status-pill">Server enforced</span></div>
        <div class="record-grid">${Object.entries(state.rolePermissions).filter(([role]) => role !== "Super Admin").map(([role, permissions]) => `<article class="record-card"><strong>${role}</strong><span class="muted">${permissions.join(", ")}</span></article>`).join("")}</div>
      </div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Status</th><th>Tenant</th></tr></thead>
        <tbody>${currentTenant.team.map((member) => `<tr><td><strong>${member.name}</strong></td><td>${member.role}</td><td>${member.contact}</td><td><span class="status-pill ${statusClass(member.status)}">${member.status}</span></td><td>${currentTenant.name}</td></tr>`).join("")}</tbody>
      </table>
    </section>
  `;
  document.querySelector("#inviteTeamBtn").addEventListener("click", inviteTeamMember);
}

async function inviteTeamMember() {
  const name = document.querySelector("#teamName").value.trim();
  const contact = document.querySelector("#teamContact").value.trim();
  const role = document.querySelector("#teamRole").value;
  if (!name || !contact) return;
  if (apiMode) {
    applyServerState(await apiRequest("/api/team", { method: "POST", body: { tenantId: state.activeTenantId, name, contact, role } }));
    renderTeam();
    return;
  }
  tenant().team.unshift({ name, role, contact, status: "Invited" });
  tenant().usage.staff += 1;
  audit(`Invited ${name} as ${role}`, "tenant_users");
  renderTeam();
}

function renderCustomers() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <div>
          <h2>Customers</h2>
          <span class="muted">Tenant-scoped customer records, purchase history, preferences, and payment status.</span>
        </div>
        <input class="search-input" id="customerSearch" placeholder="Search customers">
      </div>
    </section>
    <section class="panel">
      <div class="form-grid">
        <label>Name<input id="customerName" placeholder="Customer name"></label>
        <label>Phone<input id="customerPhone" placeholder="+91"></label>
        <label>Location<input id="customerLocation" placeholder="City"></label>
        <label>Group<input id="customerGroup" placeholder="general"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">New records are saved only inside ${currentTenant.name}.</span><button class="primary-button" id="addCustomerBtn">Add customer</button></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Import and export</h2><span class="muted">CSV customer data</span></div>
      <div class="form-grid">
        <label class="full-span">CSV file<input id="staticCustomerImportFile" type="file" accept=".csv,text/csv"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;">
        <span class="muted" id="staticCustomerImportResult">Columns: name, phone, email, location, customer_type, customer_group, notification_preference, notes.</span>
        <div>
          <button class="secondary-button" id="exportStaticCustomersBtn">Export CSV</button>
          <button class="primary-button" id="importStaticCustomersBtn">Import CSV</button>
        </div>
      </div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Name</th><th>Phone</th><th>Location</th><th>Category</th><th>Group</th><th>Payment</th><th>Total purchase</th></tr></thead>
        <tbody id="customerRows"></tbody>
      </table>
    </section>
  `;
  renderCustomerRows("");
  document.querySelector("#customerSearch").addEventListener("input", (event) => renderCustomerRows(event.target.value));
  document.querySelector("#addCustomerBtn").addEventListener("click", addCustomer);
  document.querySelector("#exportStaticCustomersBtn").addEventListener("click", exportStaticCustomers);
  document.querySelector("#importStaticCustomersBtn").addEventListener("click", importStaticCustomers);
}

function renderCustomerGroups() {
  const currentTenant = tenant();
  const groups = staticCustomerGroupRecords(currentTenant);
  appView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Active groups", groups.filter((group) => group.active).length, "Available for targeting")}
      ${metric("Grouped customers", currentTenant.customers.filter((customer) => customerGroupName(customer)).length, "Customer records assigned")}
      ${metric("Largest group", largestStaticCustomerGroupLabel(groups), "By customer count")}
      ${metric("Archived", groups.filter((group) => !group.active).length, "Hidden from new sends")}
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Create group</h2><span class="muted">Tenant-scoped CRM segment</span></div>
      <div class="form-grid">
        <label>Name<input id="newCustomerGroupName" placeholder="vip"></label>
        <label>Description<input id="newCustomerGroupDescription" placeholder="Wholesale buyers, route A, VIP accounts"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Groups appear in customer records and notification targeting.</span><button class="primary-button" id="createStaticCustomerGroupBtn">Create group</button></div>
    </section>
    <section class="record-grid">
      ${groups.map((group) => `
        <article class="record-card">
          <div class="toolbar"><strong>${group.name}</strong><span class="status-pill ${group.active ? "" : "warn"}">${group.active ? "active" : "archived"}</span></div>
          <span class="muted">${group.count} customer(s)</span>
          <p class="summary-text">${group.description || "No description"}</p>
          <div class="topbar-actions">
            <button class="secondary-button" data-static-move-group="${group.name}" ${group.active ? "" : "disabled"}>Move customers</button>
            <button class="secondary-button" data-static-archive-group="${group.name}" ${group.count ? "disabled" : ""}>Archive</button>
          </div>
        </article>
      `).join("") || "<p class=\"muted\">No groups yet.</p>"}
    </section>
  `;
  document.querySelector("#createStaticCustomerGroupBtn").addEventListener("click", createStaticCustomerGroup);
  document.querySelectorAll("[data-static-move-group]").forEach((button) => button.addEventListener("click", () => moveStaticCustomersToGroup(button.dataset.staticMoveGroup)));
  document.querySelectorAll("[data-static-archive-group]").forEach((button) => button.addEventListener("click", () => archiveStaticCustomerGroup(button.dataset.staticArchiveGroup)));
}

function staticCustomerGroupRecords(currentTenant) {
  const managed = currentTenant.customerGroups || [];
  const names = Array.from(new Set([...managed.map((group) => group.name), ...currentTenant.customers.map(customerGroupName)]));
  return names.filter(Boolean).map((name) => {
    const managedGroup = managed.find((group) => group.name === name);
    return {
      name,
      description: managedGroup?.description || "",
      active: managedGroup?.active !== false,
      count: currentTenant.customers.filter((customer) => customerGroupName(customer) === name).length
    };
  });
}

function largestStaticCustomerGroupLabel(groups) {
  const group = [...groups].sort((a, b) => b.count - a.count)[0];
  return group ? `${group.name}: ${group.count}` : "No groups";
}

async function createStaticCustomerGroup() {
  const name = document.querySelector("#newCustomerGroupName").value.trim();
  const description = document.querySelector("#newCustomerGroupDescription").value.trim();
  if (!name) return;
  if (apiMode) {
    applyServerState(await apiRequest("/api/customer-groups", { method: "POST", body: { tenantId: state.activeTenantId, name, description } }));
    renderCustomerGroups();
    return;
  }
  tenant().customerGroups = tenant().customerGroups || [];
  if (!tenant().customerGroups.some((group) => group.name.toLowerCase() === name.toLowerCase())) {
    tenant().customerGroups.push({ name, description, active: true });
    audit(`Created customer group ${name}`, "customer_groups");
  }
  renderCustomerGroups();
}

function moveStaticCustomersToGroup(groupName) {
  const names = tenant().customers.map((customer, index) => `${index + 1}. ${customer.name} (${customerGroupName(customer)})`).join("\n");
  const input = prompt(`Move which customer numbers to ${groupName}? Separate with commas.\n\n${names}`);
  if (!input) return;
  input.split(",").map((value) => Number(value.trim()) - 1).filter((index) => tenant().customers[index]).forEach((index) => {
    tenant().customers[index].group = groupName;
  });
  audit(`Moved customers to group ${groupName}`, "customer_groups");
  renderCustomerGroups();
}

function archiveStaticCustomerGroup(groupName) {
  tenant().customerGroups = tenant().customerGroups || [];
  const existing = tenant().customerGroups.find((group) => group.name === groupName);
  if (existing) existing.active = false;
  else tenant().customerGroups.push({ name: groupName, description: "", active: false });
  audit(`Archived customer group ${groupName}`, "customer_groups");
  renderCustomerGroups();
}

function renderCustomerRows(query) {
  const rows = tenant().customers
    .filter((customer) => `${customer.name} ${customer.location} ${customer.phone} ${customerGroupName(customer)}`.toLowerCase().includes(query.toLowerCase()))
    .map((customer) => `
      <tr>
        <td><strong>${customer.name}</strong></td>
        <td>${customer.phone}</td>
        <td>${customer.location}</td>
        <td>${customer.type}</td>
        <td>${customerGroupName(customer)}</td>
        <td><span class="status-pill ${statusClass(customer.payment)}">${customer.payment}</span></td>
        <td>${currency(customer.totalPurchase)}</td>
      </tr>
    `).join("");
  document.querySelector("#customerRows").innerHTML = rows;
}

async function addCustomer() {
  const name = document.querySelector("#customerName").value.trim();
  const phone = document.querySelector("#customerPhone").value.trim();
  const location = document.querySelector("#customerLocation").value.trim();
  const group = document.querySelector("#customerGroup").value.trim() || "general";
  if (!name) return;
  if (apiMode) {
    applyServerState(await apiRequest("/api/customers", { method: "POST", body: { tenantId: state.activeTenantId, name, phone: phone || "Not set", location: location || "Not set", group } }));
    renderCustomers();
    return;
  }
  tenant().customers.unshift({
    id: `c${Date.now()}`,
    name,
    phone: phone || "Not set",
    location: location || "Not set",
    type: "Retail",
    group,
    payment: "Current",
    preference: "WhatsApp",
    totalPurchase: 0
  });
  tenant().usage.customers += 1;
  audit(`Added customer ${name}`, "customers");
  renderCustomers();
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function exportStaticCustomers() {
  const header = ["name", "phone", "email", "location", "customer_type", "customer_group", "notification_preference", "notes"];
  const rows = tenant().customers.map((customer) => [
    customer.name,
    customer.phone,
    customer.email || "",
    customer.location,
    customer.type || "Retail",
    customerGroupName(customer),
    customer.preference || "WhatsApp",
    customer.notes || ""
  ]);
  const csvText = [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csvText], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${tenant().slug}-customers.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function parseSimpleCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

async function importStaticCustomers() {
  const file = document.querySelector("#staticCustomerImportFile").files[0];
  const result = document.querySelector("#staticCustomerImportResult");
  if (!file) {
    result.textContent = "Choose a CSV file first.";
    return;
  }
  const text = await file.text();
  const rows = parseSimpleCsv(text);
  const header = rows.shift()?.map((item) => item.trim()) || [];
  const nameIndex = header.indexOf("name");
  if (nameIndex < 0) {
    result.textContent = "CSV must include a name column.";
    return;
  }
  let created = 0;
  let failed = 0;
  for (const row of rows) {
    const record = Object.fromEntries(header.map((key, index) => [key, row[index]?.trim() || ""]));
    if (!record.name) {
      failed += 1;
      continue;
    }
    tenant().customers.unshift({
      id: `c${Date.now()}-${created}`,
      name: record.name,
      phone: record.phone || "Not set",
      email: record.email || "",
      location: record.location || "Not set",
      type: record.customer_type || "Retail",
      group: record.customer_group || "general",
      payment: "Current",
      preference: record.notification_preference || "WhatsApp",
      notes: record.notes || "",
      totalPurchase: 0
    });
    created += 1;
  }
  tenant().usage.customers += created;
  audit(`Imported ${created} customer(s) from CSV`, "customers");
  result.textContent = `Imported ${created}, failed ${failed}.`;
  renderCustomerRows("");
}

function renderProducts() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <div>
          <h2>Products and commodity grades</h2>
          <span class="muted">Products link to prices, inventory, purchase entries, and sales orders.</span>
        </div>
        <button class="secondary-button" id="toggleInactiveBtn">Show active products</button>
      </div>
    </section>
    <section class="panel">
      <div class="form-grid">
        <label>Product or grade<input id="productName" placeholder="RSS-4"></label>
        <label>Unit<select id="productUnit"><option>kg</option><option>ton</option><option>packet</option><option>piece</option></select></label>
        <label>Default price<input id="productPrice" type="number" placeholder="185"></label>
      </div>
      <div class="toolbar" style="margin-top: 12px;"><span class="muted">Created under tenant ${currentTenant.slug}.</span><button class="primary-button" id="addProductBtn">Add product</button></div>
    </section>
    <section class="record-grid">
      ${currentTenant.products.map((product) => productCard(product)).join("")}
    </section>
  `;
  document.querySelector("#addProductBtn").addEventListener("click", addProduct);
}

function productCard(product) {
  const available = product.stock - product.reserved;
  return `
    <article class="record-card">
      <div class="toolbar">
        <div><h3>${product.name}</h3><span class="muted">${product.unit} unit, default ${currency(product.defaultPrice)}</span></div>
        <span class="status-pill ${statusClass(available < product.lowAt ? "Overdue" : product.status)}">${available < product.lowAt ? "Low stock" : product.status}</span>
      </div>
      <div class="flow-row" style="grid-template-columns: repeat(3, 1fr);">
        <span>Stock ${number(product.stock)}</span><span>Reserved ${number(product.reserved)}</span><span>Available ${number(available)}</span>
      </div>
    </article>
  `;
}

async function addProduct() {
  const name = document.querySelector("#productName").value.trim();
  const unit = document.querySelector("#productUnit").value;
  const defaultPrice = Number(document.querySelector("#productPrice").value || 0);
  if (!name || !defaultPrice) return;
  if (apiMode) {
    applyServerState(await apiRequest("/api/products", { method: "POST", body: { tenantId: state.activeTenantId, name, unit, defaultPrice } }));
    renderProducts();
    return;
  }
  tenant().products.unshift({
    id: `p${Date.now()}`,
    name,
    unit,
    defaultPrice,
    status: "Active",
    stock: 0,
    reserved: 0,
    lowAt: 100
  });
  tenant().usage.products += 1;
  audit(`Added product ${name}`, "products");
  renderProducts();
}

function renderPrices() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Update daily price</h2><span class="muted">Manual entry for MVP</span></div>
        <div class="form-grid">
          <label>Product<select id="priceProduct">${currentTenant.products.map((product) => `<option value="${product.id}">${product.name}</option>`).join("")}</select></label>
          <label>Price<input id="priceValue" type="number" placeholder="185"></label>
          <label>Date<input id="priceDate" type="date" value="2026-06-10"></label>
        </div>
        <div class="toolbar" style="margin-top: 12px;"><span class="muted">Stores price history and previous-day comparison.</span><button class="primary-button" id="addPriceBtn">Save price</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Trend</h2><span class="muted">Latest product-wise price</span></div>
        <div class="price-list">${currentTenant.prices.map((price) => priceRow(price)).join("")}</div>
      </div>
    </section>
  `;
  document.querySelector("#addPriceBtn").addEventListener("click", addPrice);
}

function priceRow(price) {
  const diff = price.price - price.previous;
  return `<div class="price-row"><div><strong>${productName(price.productId)}</strong><span class="muted"> ${price.date}</span></div><strong>${currency(price.price)}</strong><span class="${diff >= 0 ? "trend-up" : "trend-down"}">${diff > 0 ? "+" : ""}${currency(diff)}</span></div>`;
}

async function addPrice() {
  const productId = document.querySelector("#priceProduct").value;
  const price = Number(document.querySelector("#priceValue").value || 0);
  const date = document.querySelector("#priceDate").value;
  if (!price) return;
  if (apiMode) {
    applyServerState(await apiRequest("/api/prices", { method: "POST", body: { tenantId: state.activeTenantId, productId, price, date } }));
    renderPrices();
    return;
  }
  const previous = tenant().prices.find((item) => item.productId === productId)?.price || price;
  tenant().prices.unshift({ productId, date, price, previous });
  audit(`Updated ${productName(productId)} price to ${currency(price)}`, "daily_prices");
  renderPrices();
}

function renderInventory() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Warehouses", "3", "Main, river side, cold room")}
      ${metric("Low stock items", currentTenant.products.filter((item) => item.stock - item.reserved < item.lowAt).length, "Auto-alert enabled")}
      ${metric("Incoming purchases", currentTenant.purchases.length, "Quality and transit tracked")}
      ${metric("Reserved stock", number(currentTenant.products.reduce((sum, item) => sum + item.reserved, 0)), "Committed to orders")}
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Product</th><th>Total stock</th><th>Reserved</th><th>Available</th><th>Low stock threshold</th><th>Status</th></tr></thead>
        <tbody>
          ${currentTenant.products.map((product) => {
            const available = product.stock - product.reserved;
            const low = available < product.lowAt;
            return `<tr><td><strong>${product.name}</strong></td><td>${number(product.stock)} ${product.unit}</td><td>${number(product.reserved)} ${product.unit}</td><td>${number(available)} ${product.unit}</td><td>${number(product.lowAt)} ${product.unit}</td><td><span class="status-pill ${low ? "bad" : ""}">${low ? "Low stock" : "Healthy"}</span></td></tr>`;
          }).join("")}
        </tbody>
      </table>
    </section>
  `;
}

function renderOrders() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Sales orders</h2><span class="muted">Inventory reservation and dispatch status</span></div>
        <div class="record-grid">
          ${currentTenant.orders.map((order) => `
            <article class="order-row">
              <div class="toolbar"><strong>${order.id} - ${order.customer}</strong><span class="status-pill ${statusClass(order.delivery)}">${order.delivery}</span></div>
              <span class="muted">${order.product}, ${number(order.quantity)} units, ${currency(order.total)}</span>
              <div class="flow-row" style="grid-template-columns: repeat(3, 1fr);"><span>${order.payment}</span><span>${order.dispatch}</span><span>${order.delivery}</span></div>
            </article>
          `).join("")}
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Purchases</h2><span class="muted">Supplier to warehouse tracking</span></div>
        <div class="record-grid">
          ${currentTenant.purchases.map((purchase) => `
            <article class="order-row">
              <div class="toolbar"><strong>${purchase.id} - ${purchase.supplier}</strong><span class="status-pill ${statusClass(purchase.payment)}">${purchase.payment}</span></div>
              <span class="muted">${purchase.product}, ${number(purchase.quantity)} units, ${currency(purchase.total)}</span>
              <span class="status-pill warn">${purchase.transport}</span>
            </article>
          `).join("")}
        </div>
      </div>
    </section>
  `;
}

function renderPayments() {
  const currentTenant = tenant();
  const totalDue = currentTenant.payments.reduce((sum, item) => sum + item.due, 0);
  const totalPaid = currentTenant.payments.reduce((sum, item) => sum + item.paid, 0);
  const overdue = currentTenant.payments.filter((item) => item.status === "Overdue").length;
  appView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Total due", currency(totalDue), "Customer and supplier payments")}
      ${metric("Collected", currency(totalPaid), "Recorded payment value")}
      ${metric("Pending", currency(totalDue - totalPaid), "Needs follow-up")}
      ${metric("Overdue", overdue, "AI reminder suggested")}
    </section>
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Record payment</h2><span class="muted">Updates payment status in this tenant only</span></div>
        <div class="form-grid">
          <label>Party<input id="paymentParty" placeholder="Customer or supplier"></label>
          <label>Amount due<input id="paymentDue" type="number" placeholder="100000"></label>
          <label>Amount paid<input id="paymentPaid" type="number" placeholder="25000"></label>
          <label>Type<select id="paymentType"><option>Customer</option><option>Supplier</option></select></label>
          <label>Due date<input id="paymentDate" type="date" value="2026-06-20"></label>
          <label>Mode<select id="paymentMode"><option>Bank transfer</option><option>UPI</option><option>Cash</option><option>Cheque</option></select></label>
        </div>
        <div class="toolbar" style="margin-top: 12px;"><span class="muted">AI can generate follow-up messages for pending and overdue rows.</span><button class="primary-button" id="addPaymentBtn">Save payment</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>AI follow-up</h2><span class="status-pill warn">Draft</span></div>
        <textarea class="message-box" readonly>${paymentReminder(currentTenant)}</textarea>
      </div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Party</th><th>Type</th><th>Due</th><th>Paid</th><th>Pending</th><th>Due date</th><th>Status</th></tr></thead>
        <tbody>${currentTenant.payments.map((item) => `<tr><td><strong>${item.party}</strong></td><td>${item.type}</td><td>${currency(item.due)}</td><td>${currency(item.paid)}</td><td>${currency(item.due - item.paid)}</td><td>${item.dueDate}</td><td><span class="status-pill ${statusClass(item.status)}">${item.status}</span></td></tr>`).join("")}</tbody>
      </table>
    </section>
  `;
  document.querySelector("#addPaymentBtn").addEventListener("click", addPayment);
}

function paymentReminder(currentTenant) {
  const target = currentTenant.payments.find((item) => item.status === "Overdue") || currentTenant.payments.find((item) => item.status !== "Paid");
  if (!target) return "All payments are clear today.";
  return `Payment reminder for ${target.party}: ${currency(target.due - target.paid)} is pending for ${currentTenant.name}. Please arrange payment before ${target.dueDate}. Contact ${currentTenant.phone} if you need invoice or account details.`;
}

async function addPayment() {
  const party = document.querySelector("#paymentParty").value.trim();
  const due = Number(document.querySelector("#paymentDue").value || 0);
  const paid = Number(document.querySelector("#paymentPaid").value || 0);
  if (!party || !due) return;
  const payload = {
    tenantId: state.activeTenantId,
    party,
    type: document.querySelector("#paymentType").value,
    due,
    paid,
    dueDate: document.querySelector("#paymentDate").value,
    mode: document.querySelector("#paymentMode").value
  };
  if (apiMode) {
    applyServerState(await apiRequest("/api/payments", { method: "POST", body: payload }));
    renderPayments();
    return;
  }
  const status = paid >= due ? "Paid" : paid > 0 ? "Partial" : "Pending";
  tenant().payments.unshift({
    party,
    type: document.querySelector("#paymentType").value,
    due,
    paid,
    dueDate: document.querySelector("#paymentDate").value,
    mode: document.querySelector("#paymentMode").value,
    status
  });
  audit(`Recorded payment row for ${party}`, "payments");
  renderPayments();
}

function renderNotifications() {
  const currentTenant = tenant();
  const leadPrice = currentTenant.prices[0];
  const message = generatePriceMessage(currentTenant, leadPrice);
  appView.innerHTML = `
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>AI message generator</h2><span class="status-pill">Editable</span></div>
        <div class="form-grid" style="margin-bottom: 12px;">
          <label>Template
            <select id="notificationTemplate">
              ${staticNotificationTemplates(currentTenant).map((template, index) => `<option value="${index}">${template.name}</option>`).join("")}
            </select>
          </label>
          <label>Audience
            <select id="notificationAudience">
              <option value="all_customers">All customers</option>
              <option value="selected_customers">Selected customers</option>
              <option value="customer_group">Customer group</option>
            </select>
          </label>
          <label id="notificationGroupPicker" hidden>Group
            <select id="notificationCustomerGroup">
              ${staticCustomerGroups(currentTenant).map((group) => `<option value="${group}">${group}</option>`).join("")}
            </select>
          </label>
        </div>
        <textarea class="message-box" id="aiMessage">${message}</textarea>
        <fieldset id="notificationCustomerPicker" class="checkbox-group" hidden style="margin-top: 12px;">
          <legend>Selected customers <span id="notificationCustomerCount" class="muted">0 selected</span></legend>
          ${currentTenant.customers.map((customer) => `
            <label>
              <input type="checkbox" name="notificationCustomers" value="${customer.id}">
              <span>${customer.name}${customer.phone ? `, ${customer.phone}` : ""}</span>
            </label>
          `).join("") || "<p class=\"muted\">No customers yet.</p>"}
        </fieldset>
        <div class="toolbar" style="margin-top: 12px;">
          <div>
            <button class="secondary-button" id="regenBtn">Regenerate</button>
            <button class="secondary-button" id="applyTemplateBtn">Apply template</button>
            <button class="secondary-button" id="saveTemplateBtn">Save template</button>
            <button class="primary-button" id="sendBtn">Queue notification</button>
          </div>
          <span class="muted">WhatsApp, SMS, email, and in-app channels.</span>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Delivery history</h2><span class="muted">Retry failures from here</span></div>
        <div class="record-grid" id="notificationRows">${notificationRows(currentTenant)}</div>
      </div>
    </section>
  `;
  document.querySelector("#regenBtn").addEventListener("click", () => {
    document.querySelector("#aiMessage").value = generatePriceMessage(currentTenant, currentTenant.prices[Math.floor(Math.random() * currentTenant.prices.length)]);
  });
  document.querySelector("#applyTemplateBtn").addEventListener("click", () => {
    const template = staticNotificationTemplates(currentTenant)[Number(document.querySelector("#notificationTemplate").value || 0)];
    if (template) document.querySelector("#aiMessage").value = renderStaticTemplate(currentTenant, template.body);
  });
  document.querySelector("#saveTemplateBtn").addEventListener("click", () => {
    const name = prompt("Template name");
    const body = document.querySelector("#aiMessage").value.trim();
    if (!name || !body) return;
    currentTenant.notificationTemplates = staticNotificationTemplates(currentTenant);
    currentTenant.notificationTemplates.unshift({ name, type: "general", channel: "WhatsApp", body, active: true });
    audit(`Saved notification template ${name}`, "notification_templates");
    renderNotifications();
  });
  document.querySelector("#notificationAudience").addEventListener("change", updateStaticNotificationPicker);
  document.querySelectorAll("[name='notificationCustomers']").forEach((checkbox) => checkbox.addEventListener("change", updateStaticNotificationPicker));
  document.querySelector("#sendBtn").addEventListener("click", async () => {
    const audienceMode = document.querySelector("#notificationAudience").value;
    const selectedCustomerIds = selectedStaticNotificationCustomerIds();
    const selectedGroup = document.querySelector("#notificationCustomerGroup")?.value || "";
    if (audienceMode === "selected_customers" && !selectedCustomerIds.length) {
      alert("Select at least one customer before queueing this notification.");
      return;
    }
    if (audienceMode === "customer_group" && !selectedGroup) {
      alert("Create or select a customer group before queueing this notification.");
      return;
    }
    const groupCustomerIds = currentTenant.customers.filter((customer) => customerGroupName(customer) === selectedGroup).map((customer) => customer.id);
    const audience = audienceMode === "selected_customers" ? `${selectedCustomerIds.length} selected customer(s)` : audienceMode === "customer_group" ? `Group: ${selectedGroup}` : "All customers";
    const targetCustomerIds = audienceMode === "selected_customers" ? selectedCustomerIds : audienceMode === "customer_group" ? groupCustomerIds : [];
    if (apiMode) {
      applyServerState(await apiRequest("/api/notifications/send", { method: "POST", body: { tenantId: state.activeTenantId, channel: "WhatsApp", audience, customerIds: targetCustomerIds, customerGroup: audienceMode === "customer_group" ? selectedGroup : null } }));
      renderNotifications();
      return;
    }
    currentTenant.notifications.unshift({ channel: "WhatsApp", audience, status: "Queued", sent: 0, failed: 0 });
    currentTenant.usage.notifications += audienceMode === "all_customers" ? currentTenant.customers.length : targetCustomerIds.length;
    audit(`Queued WhatsApp notification to ${audience.toLowerCase()}`, "notifications");
    renderNotifications();
  });
  updateStaticNotificationPicker();
}

function selectedStaticNotificationCustomerIds() {
  return Array.from(document.querySelectorAll("[name='notificationCustomers']:checked")).map((item) => item.value);
}

function staticNotificationTemplates(currentTenant) {
  if (!currentTenant.notificationTemplates) {
    currentTenant.notificationTemplates = [
      { name: "Daily price update", type: "price_message", channel: "WhatsApp", body: "Hello {customer_name}, today {latest_product} price at {business_name} is {latest_price}. Contact {business_phone} to place your order.", active: true },
      { name: "Payment reminder", type: "payment_reminder", channel: "WhatsApp", body: "Hello {customer_name}, {due_amount} is pending with {business_name}. Please arrange payment by {due_date}.", active: true }
    ];
  }
  return currentTenant.notificationTemplates.filter((template) => template.active !== false);
}

function renderStaticTemplate(currentTenant, body) {
  const customer = currentTenant.customers[0] || {};
  const price = currentTenant.prices[0] || {};
  const product = currentTenant.products.find((item) => item.id === price.productId) || {};
  const payment = currentTenant.payments.find((item) => item.status !== "Paid") || {};
  const variables = {
    business_name: currentTenant.name,
    business_phone: currentTenant.whatsapp || currentTenant.phone || "",
    customer_name: customer.name || "Customer",
    customer_group: customerGroupName(customer),
    latest_product: product.name || "product",
    latest_price: price.price ? currency(price.price) : "",
    due_amount: payment.due ? currency(payment.due - (payment.paid || 0)) : "",
    due_date: payment.dueDate || ""
  };
  return body.replace(/{([a-zA-Z0-9_]+)}/g, (match, key) => variables[key] || match);
}

function updateStaticNotificationPicker() {
  const audience = document.querySelector("#notificationAudience")?.value;
  const picker = document.querySelector("#notificationCustomerPicker");
  const groupPicker = document.querySelector("#notificationGroupPicker");
  const count = document.querySelector("#notificationCustomerCount");
  if (!picker || !count) return;
  picker.hidden = audience !== "selected_customers";
  if (groupPicker) groupPicker.hidden = audience !== "customer_group";
  count.textContent = `${selectedStaticNotificationCustomerIds().length} selected`;
}

function customerGroupName(customer) {
  return customer.group || customer.customer_group || customer.type || "general";
}

function staticCustomerGroups(currentTenant) {
  const groups = currentTenant.customers.map(customerGroupName).filter(Boolean);
  return Array.from(new Set(groups.length ? groups : ["general"]));
}

function generatePriceMessage(currentTenant, price) {
  const diff = price.price - price.previous;
  const trend = diff > 0 ? `increased by ${currency(diff)}` : diff < 0 ? `decreased by ${currency(Math.abs(diff))}` : "remained unchanged";
  return `Today ${productName(price.productId)} price is ${currency(price.price)} per unit at ${currentTenant.name}. The price has ${trend} compared to yesterday. Contact ${currentTenant.whatsapp} on WhatsApp to place your order.`;
}

function notificationRows(currentTenant) {
  return currentTenant.notifications.map((item) => `
    <article class="record-card">
      <div class="toolbar"><strong>${item.channel}</strong><span class="status-pill ${statusClass(item.status)}">${item.status}</span></div>
      <span class="muted">${item.audience}</span>
      <div class="flow-row" style="grid-template-columns: repeat(2, 1fr);"><span>Sent ${number(item.sent)}</span><span>Failed ${number(item.failed)}</span></div>
    </article>
  `).join("");
}

function renderPublicPage() {
  const currentTenant = tenant();
  appView.innerHTML = `
    <section class="business-page">
      <div class="public-hero">
        <p class="eyebrow" style="color:#e4b363;">${currentTenant.industry}</p>
        <h2>${currentTenant.name}</h2>
        <p>${currentTenant.about}</p>
        <div class="topbar-actions"><button class="primary-button">WhatsApp</button><button class="secondary-button">Send enquiry</button></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Public page controls</h2><span class="status-pill ${currentTenant.published ? "" : "warn"}">${currentTenant.published ? "Published" : "Draft"}</span></div>
        <p class="muted">URL: yourapp.com/business/${currentTenant.slug}</p>
        <div class="catalogue-grid">
          ${currentTenant.products.map((product) => `<article class="catalogue-item"><strong>${product.name}</strong><p class="muted">${currency(product.defaultPrice)} per ${product.unit}</p></article>`).join("")}
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Enquiries</h2><span class="muted">From public business page</span></div>
        <div class="record-grid">${currentTenant.enquiries.map((item) => `<article class="record-card"><strong>${item.name}</strong><span class="muted">${item.product}, ${item.quantity}</span><span class="status-pill ${statusClass(item.status)}">${item.status}</span></article>`).join("") || "<p class=\"muted\">No enquiries yet.</p>"}</div>
      </div>
    </section>
  `;
}

function renderReports() {
  const currentTenant = tenant();
  const sales = currentTenant.orders.reduce((sum, item) => sum + item.total, 0);
  const purchases = currentTenant.purchases.reduce((sum, item) => sum + item.total, 0);
  const stockValue = currentTenant.products.reduce((sum, item) => sum + item.stock * item.defaultPrice, 0);
  const pendingPayments = currentTenant.payments.reduce((sum, item) => sum + (item.due - item.paid), 0);
  appView.innerHTML = `
    <section class="metrics-grid">
      ${metric("Sales report", currency(sales), "Current sales orders")}
      ${metric("Purchase report", currency(purchases), "Supplier purchases")}
      ${metric("Inventory value", currency(stockValue), "Estimated from default price")}
      ${metric("Payment risk", currency(pendingPayments), "Pending amount")}
    </section>
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Price history report</h2><span class="muted">Latest entries</span></div>
        <div class="price-list">${currentTenant.prices.slice(0, 8).map((price) => priceRow(price)).join("") || "<p class=\"muted\">No prices yet.</p>"}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>AI risk summary</h2><span class="status-pill">Generated</span></div>
        <p class="summary-text">${aiSummary(currentTenant)} Payment exposure is ${currency(pendingPayments)}. ${currentTenant.enquiries.length} public enquiries can be converted into orders.</p>
      </div>
    </section>
  `;
}

function renderAudit() {
  const user = sessionUser();
  const logs = user.isSuperAdmin ? state.auditLogs : state.auditLogs.filter((item) => item.tenantId === tenant().id);
  appView.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h2>Important actions</h2><button class="secondary-button" id="downloadStaticBackupBtn">Download backup</button></div>
      <p class="muted">${user.isSuperAdmin ? "All tenants" : tenant().name}</p>
      <div class="timeline">
        ${logs.map((item) => `<article><strong>${item.action}</strong><span>${item.actor} on ${item.entity}</span><small>${item.time}</small></article>`).join("")}
      </div>
    </section>
  `;
  document.querySelector("#downloadStaticBackupBtn").addEventListener("click", downloadStaticTenantBackup);
}

function downloadStaticTenantBackup() {
  const currentTenant = tenant();
  const backup = {
    format: "tradeos.static_tenant_backup.v1",
    exportedAt: new Date().toISOString(),
    tenant: currentTenant,
    auditLogs: state.auditLogs.filter((item) => item.tenantId === currentTenant.id)
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${currentTenant.slug}-backup.json`;
  link.click();
  URL.revokeObjectURL(url);
  audit(`Exported tenant backup`, "tenant_backups");
}

function renderAdmin() {
  appView.innerHTML = `
    <section class="admin-grid">
      ${state.tenants.map((item) => `
        <article class="metric">
          <span>${item.industry}</span>
          <strong>${item.name}</strong>
          <small>${item.plan} plan, ${item.usage.customers} customers, ${item.usage.notifications} notifications</small>
          <p><span class="status-pill ${statusClass(item.status)}">${item.status}</span></p>
        </article>
      `).join("")}
    </section>
    <section class="split-grid">
      <div class="panel">
        <div class="panel-head"><h2>Plan limits</h2><span class="muted">Subscription control</span></div>
        <div class="record-grid">
          <article class="record-card"><strong>Free</strong><span class="muted">2 staff, 50 customers, 100 notifications, 20 AI messages</span></article>
          <article class="record-card"><strong>Basic</strong><span class="muted">5 staff, 500 customers, 1,000 notifications, 100 AI messages</span></article>
          <article class="record-card"><strong>Pro</strong><span class="muted">15 staff, 5,000 customers, 10,000 notifications, 1,000 AI messages</span></article>
          <article class="record-card"><strong>Enterprise</strong><span class="muted">Custom users, custom usage, priority support</span></article>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>System health</h2><span class="status-pill">Healthy</span></div>
        <div class="flow-row" style="grid-template-columns: repeat(2, 1fr);"><span>API online</span><span>DB online</span><span>Worker idle</span><span>Queue normal</span></div>
      </div>
    </section>
    <section class="table-panel">
      <table>
        <thead><tr><th>Tenant</th><th>Owner</th><th>Plan</th><th>Staff</th><th>AI usage</th><th>Status</th></tr></thead>
        <tbody>
          ${state.tenants.map((item) => `<tr><td><strong>${item.name}</strong></td><td>${item.owner}</td><td>${item.plan}</td><td>${item.usage.staff}</td><td>${item.usage.ai}</td><td><span class="status-pill ${statusClass(item.status)}">${item.status}</span></td></tr>`).join("")}
        </tbody>
      </table>
    </section>
  `;
}

function route() {
  renderShell();
  const renderers = {
    signup: renderSignup,
    dashboard: renderDashboard,
    team: renderTeam,
    customers: renderCustomers,
    customerGroups: renderCustomerGroups,
    products: renderProducts,
    prices: renderPrices,
    inventory: renderInventory,
    orders: renderOrders,
    payments: renderPayments,
    notifications: renderNotifications,
    reports: renderReports,
    audit: renderAudit,
    publicPage: renderPublicPage,
    admin: renderAdmin
  };
  renderers[state.activeView]();
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.view === "admin" && !sessionUser().isSuperAdmin) return;
    state.activeView = button.dataset.view;
    route();
  });
});

accountSelect.addEventListener("change", async (event) => {
  if (apiMode) {
    applyServerState(await apiRequest("/api/login", { method: "POST", body: { userId: event.target.value } }));
    route();
    return;
  }
  state.sessionUserId = event.target.value;
  applyTenantAccess();
  saveState();
  route();
});

tenantSelect.addEventListener("change", async (event) => {
  if (!sessionUser().isSuperAdmin) return;
  if (apiMode) {
    await refreshFromApi(event.target.value);
    route();
    return;
  }
  state.activeTenantId = event.target.value;
  saveState();
  route();
});

document.querySelector("#generateSummaryBtn").addEventListener("click", () => {
  state.activeView = "dashboard";
  route();
});

document.querySelector("#publishBtn").addEventListener("click", async () => {
  if (apiMode) {
    applyServerState(await apiRequest("/api/business-page/publish", { method: "POST", body: { tenantId: state.activeTenantId } }));
    state.activeView = "publicPage";
    route();
    return;
  }
  tenant().published = true;
  audit(`Published public page for ${tenant().name}`, "business_pages");
  state.activeView = "publicPage";
  route();
});

document.querySelector("#resetDemoBtn").addEventListener("click", resetDemo);

async function initApp() {
  if (location.protocol !== "file:") {
    try {
      await refreshFromApi();
    } catch (error) {
      console.warn("API mode unavailable, using browser state", error);
    }
  }
  route();
}

initApp();
