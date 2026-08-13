const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DB_FILE = process.env.TRADEOS_DEMO_DB_FILE ? path.resolve(process.env.TRADEOS_DEMO_DB_FILE) : path.join(ROOT, "data", "db.json");
const DATA_DIR = path.dirname(DB_FILE);
const PUBLIC_FILES = new Set(["/", "/index.html", "/styles.css", "/app.js", "/fastapi.html", "/fastapi-app.js"]);

function seedFromApp() {
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const start = app.indexOf("const state = ");
  const end = app.indexOf("\n\nconst STORAGE_KEY");
  if (start === -1 || end === -1) throw new Error("Could not locate seed state in app.js");
  const source = `${app.slice(start, end)}\nstate;`;
  return vm.runInNewContext(source, {}, { timeout: 1000 });
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(DB_FILE)) {
    const seed = seedFromApp();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  return Object.fromEntries(header.split(";").filter(Boolean).map((part) => {
    const [key, ...value] = part.trim().split("=");
    return [key, decodeURIComponent(value.join("="))];
  }));
}

function currentUser(req, db) {
  const userId = db.sessionUserId || parseCookies(req).tradeos_user || "owner-kerala";
  return db.users.find((user) => user.id === userId) || db.users[0];
}

function resolveTenantId(req, db, body = {}) {
  const user = currentUser(req, db);
  if (user.isSuperAdmin) return body.tenantId || new URL(req.url, `http://${req.headers.host}`).searchParams.get("tenantId") || db.activeTenantId;
  return user.tenantId;
}

function scopedState(req, db, tenantIdOverride) {
  const user = currentUser(req, db);
  const activeTenantId = user.isSuperAdmin ? tenantIdOverride || db.activeTenantId || db.tenants[0].id : user.tenantId;
  return {
    ...db,
    sessionUserId: user.id,
    activeTenantId,
    users: db.users,
    tenants: user.isSuperAdmin ? db.tenants : db.tenants.filter((tenant) => tenant.id === user.tenantId),
    auditLogs: user.isSuperAdmin ? db.auditLogs : db.auditLogs.filter((log) => log.tenantId === user.tenantId)
  };
}

function sendJson(res, status, payload, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("Request body too large"));
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function audit(db, tenantId, actor, action, entity) {
  db.auditLogs.unshift({
    tenantId,
    actor,
    action,
    entity,
    time: new Date().toISOString().slice(0, 16).replace("T", " ")
  });
}

function tenantById(db, tenantId) {
  const tenant = db.tenants.find((item) => item.id === tenantId);
  if (!tenant) throw new Error("Tenant not found");
  return tenant;
}

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const fulfilmentStages = ["Confirmed", "Reserved", "Packed", "Dispatched", "Delivered"];

function fulfilmentStage(order) {
  if (order.fulfilmentStage) return order.fulfilmentStage;
  if (order.delivery === "Delivered") return "Delivered";
  if (order.delivery === "In transit" || order.dispatch === "Dispatched") return "Dispatched";
  if (["Packed", "Ready"].includes(order.dispatch)) return "Packed";
  if (order.dispatch === "Reserved") return "Reserved";
  return "Confirmed";
}

async function handleApi(req, res) {
  const db = readDb();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const user = currentUser(req, db);

  try {
    if (req.method === "GET" && url.pathname === "/api/bootstrap") {
      return sendJson(res, 200, scopedState(req, db, url.searchParams.get("tenantId")));
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      const body = await readBody(req);
      const nextUser = db.users.find((item) => item.id === body.userId);
      if (!nextUser) return sendJson(res, 404, { error: "User not found" });
      db.sessionUserId = nextUser.id;
      if (!nextUser.isSuperAdmin) db.activeTenantId = nextUser.tenantId;
      writeDb(db);
      return sendJson(res, 200, scopedState(req, db), {
        "set-cookie": `tradeos_user=${encodeURIComponent(nextUser.id)}; Path=/; SameSite=Lax`
      });
    }

    if (req.method === "POST" && url.pathname === "/api/tenants") {
      const body = await readBody(req);
      if (!body.owner || !body.name) return sendJson(res, 400, { error: "Owner and business name are required" });
      const slug = slugify(body.name);
      const id = `${slug}-${Date.now()}`;
      const ownerUserId = `owner-${id}`;
      db.tenants.push({
        id,
        name: body.name,
        slug,
        industry: body.industry || "Natural rubber trader",
        owner: body.owner,
        plan: body.plan || "Free",
        status: "Trial",
        location: body.location || "Not set",
        phone: body.phone || "Not set",
        whatsapp: body.phone || "Not set",
        about: `${body.name} is setting up a public business page on TradeOS.`,
        published: false,
        customers: [],
        customerGroups: [{ name: "general", description: "Default customer group", active: true }],
        products: [],
        prices: [],
        suppliers: [],
        orders: [],
        purchases: [],
        notifications: [],
        payments: [],
        team: [{ name: body.owner, role: "Business Owner", contact: body.phone || "Not set", status: "Active" }],
        enquiries: [],
        usage: { staff: 1, customers: 0, products: 0, notifications: 0, ai: 0 }
      });
      db.users.push({ id: ownerUserId, name: body.owner, role: "Business Owner", tenantId: id, isSuperAdmin: false });
      db.sessionUserId = ownerUserId;
      db.activeTenantId = id;
      audit(db, id, body.owner, `Created tenant ${body.name}`, "tenants");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db), {
        "set-cookie": `tradeos_user=${encodeURIComponent(ownerUserId)}; Path=/; SameSite=Lax`
      });
    }

    const body = ["POST", "PATCH"].includes(req.method) ? await readBody(req) : {};
    const tenantId = resolveTenantId(req, db, body);
    const currentTenant = tenantById(db, tenantId);

    const orderStageMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/stage$/);
    if (req.method === "PATCH" && orderStageMatch) {
      const orderId = decodeURIComponent(orderStageMatch[1]);
      const order = currentTenant.orders.find((item) => item.id === orderId);
      if (!order) return sendJson(res, 404, { error: "Order not found" });
      const currentStage = fulfilmentStage(order);
      const currentIndex = fulfilmentStages.indexOf(currentStage);
      const requestedIndex = fulfilmentStages.indexOf(body.stage);
      if (requestedIndex === -1) return sendJson(res, 400, { error: "Invalid fulfilment stage" });
      if (requestedIndex !== currentIndex + 1) {
        return sendJson(res, 409, { error: `Order can only move from ${currentStage} to ${fulfilmentStages[currentIndex + 1] || "complete"}` });
      }
      order.fulfilmentStage = body.stage;
      order.dispatch = body.stage === "Delivered" ? "Dispatched" : body.stage;
      order.delivery = body.stage === "Delivered" ? "Delivered" : body.stage === "Dispatched" ? "In transit" : "Pending";
      order.fulfilmentHistory = order.fulfilmentHistory || [];
      order.fulfilmentHistory.push({ stage: body.stage, actor: user.name, time: new Date().toISOString() });
      audit(db, tenantId, user.name, `Moved sales order ${order.id} to ${body.stage}`, "sales_orders");
      writeDb(db);
      return sendJson(res, 200, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/customers") {
      const customer = { id: `c${Date.now()}`, type: "Retail", group: body.group || "general", payment: "Current", preference: "WhatsApp", totalPurchase: 0, ...body };
      delete customer.tenantId;
      currentTenant.customerGroups = currentTenant.customerGroups || [];
      if (!currentTenant.customerGroups.some((group) => group.name === customer.group)) {
        currentTenant.customerGroups.push({ name: customer.group, description: "", active: true });
      }
      currentTenant.customers.unshift(customer);
      currentTenant.usage.customers += 1;
      audit(db, tenantId, user.name, `Added customer ${customer.name}`, "customers");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/customer-groups") {
      const name = String(body.name || "").trim();
      if (!name) return sendJson(res, 400, { error: "Group name is required" });
      currentTenant.customerGroups = currentTenant.customerGroups || [];
      if (currentTenant.customerGroups.some((group) => group.name.toLowerCase() === name.toLowerCase())) {
        return sendJson(res, 409, { error: "Customer group already exists" });
      }
      currentTenant.customerGroups.push({ name, description: body.description || "", active: true });
      audit(db, tenantId, user.name, `Created customer group ${name}`, "customer_groups");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/products") {
      const product = { id: `p${Date.now()}`, status: "Active", stock: 0, reserved: 0, lowAt: 100, ...body };
      delete product.tenantId;
      currentTenant.products.unshift(product);
      currentTenant.usage.products += 1;
      audit(db, tenantId, user.name, `Added product ${product.name}`, "products");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/prices") {
      const previous = currentTenant.prices.find((item) => item.productId === body.productId)?.price || body.price;
      currentTenant.prices.unshift({ productId: body.productId, date: body.date, price: Number(body.price), previous });
      const product = currentTenant.products.find((item) => item.id === body.productId);
      audit(db, tenantId, user.name, `Updated ${product?.name || "product"} price`, "daily_prices");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/team") {
      const member = { name: body.name, role: body.role, contact: body.contact, status: "Invited" };
      currentTenant.team.unshift(member);
      currentTenant.usage.staff += 1;
      audit(db, tenantId, user.name, `Invited ${member.name} as ${member.role}`, "tenant_users");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/payments") {
      const due = Number(body.due || 0);
      const paid = Number(body.paid || 0);
      const payment = { ...body, due, paid, status: paid >= due ? "Paid" : paid > 0 ? "Partial" : "Pending" };
      delete payment.tenantId;
      currentTenant.payments.unshift(payment);
      audit(db, tenantId, user.name, `Recorded payment row for ${payment.party}`, "payments");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/notifications/send") {
      const customerIds = Array.isArray(body.customerIds) ? body.customerIds : [];
      const groupCustomerIds = body.customerGroup ? currentTenant.customers.filter((customer) => (customer.group || customer.customer_group || customer.type || "general") === body.customerGroup).map((customer) => customer.id) : [];
      const targetIds = body.customerGroup ? groupCustomerIds : customerIds;
      const audience = body.audience || (body.customerGroup ? `Group: ${body.customerGroup}` : targetIds.length ? `${targetIds.length} selected customer(s)` : "All customers");
      currentTenant.notifications.unshift({
        channel: body.channel || "WhatsApp",
        audience,
        status: "Queued",
        sent: 0,
        failed: 0,
        message: body.message || "",
        customerIds: targetIds,
        context: body.context || null
      });
      currentTenant.usage.notifications += targetIds.length || currentTenant.customers.length;
      audit(db, tenantId, user.name, `Queued notification to ${audience.toLowerCase()}`, "notifications");
      writeDb(db);
      return sendJson(res, 201, scopedState(req, db, tenantId));
    }

    if (req.method === "POST" && url.pathname === "/api/business-page/publish") {
      currentTenant.published = true;
      audit(db, tenantId, user.name, `Published public page for ${currentTenant.name}`, "business_pages");
      writeDb(db);
      return sendJson(res, 200, scopedState(req, db, tenantId));
    }

    return sendJson(res, 404, { error: "API route not found" });
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
}

function serveFile(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!PUBLIC_FILES.has(pathname)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const file = path.join(ROOT, pathname.slice(1));
  const ext = path.extname(file);
  const type = ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : "application/javascript";
  res.writeHead(200, { "content-type": type });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) return handleApi(req, res);
  return serveFile(req, res);
});

server.listen(PORT, () => {
  console.log(`TradeOS working demo API/static server running at http://localhost:${PORT}`);
});
