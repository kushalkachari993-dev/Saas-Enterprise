async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: options.method || "GET",
      headers: { "content-type": "application/json", ...(options.headers || {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: "same-origin"
    });
  } catch (error) {
    throw new Error("Demo API is not reachable. Run npm run api, or switch to FastAPI mode.");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed with ${response.status}`);
  return payload;
}

export const demoApi = {
  bootstrap(tenantId) {
    const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
    return request(`/api/bootstrap${query}`);
  },
  login(userId) {
    return request("/api/login", { method: "POST", body: { userId } });
  },
  createCustomer(body) {
    return request("/api/customers", { method: "POST", body });
  },
  createProduct(body) {
    return request("/api/products", { method: "POST", body });
  },
  createPayment(body) {
    return request("/api/payments", { method: "POST", body });
  },
  updateOrderStage(orderId, body) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/stage`, { method: "PATCH", body });
  },
  inviteTeamMember(body) {
    return request("/api/team", { method: "POST", body });
  },
  createCustomerGroup(body) {
    return request("/api/customer-groups", { method: "POST", body });
  },
  sendNotification(body) {
    return request("/api/notifications/send", { method: "POST", body });
  },
  publishPage(tenantId) {
    return request("/api/business-page/publish", { method: "POST", body: { tenantId } });
  }
};
