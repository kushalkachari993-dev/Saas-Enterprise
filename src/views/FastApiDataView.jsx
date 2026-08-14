import { useEffect, useMemo, useState } from "react";
import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { Button } from "../design-system/Button.jsx";
import { ConfirmDialog, Dialog } from "../design-system/Dialog.jsx";
import { Alert, LoadingBlock, PartialFailureList } from "../design-system/Feedback.jsx";
import { SelectField, TextAreaField, TextField } from "../design-system/Field.jsx";
import { useToast } from "../design-system/Toast.jsx";
import { currency, number } from "../lib/format.js";
import { fastApi } from "../services/fastApi.js";

const today = new Date().toISOString().slice(0, 10);

export function FastApiDataView({ apiBase, activeTab = "overview" }) {
  const [status, setStatus] = useState("Loading FastAPI data...");
  const [data, setData] = useState(emptyData());
  const [moduleErrors, setModuleErrors] = useState([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { notify } = useToast();
  const busy = isLoading || isSaving;

  async function refresh(message = "FastAPI data refreshed") {
    setIsLoading(true);
    setError("");
    setStatus("Loading FastAPI data...");
    try {
      const payload = await fastApi.loadBusinessData(apiBase);
      setData(payload.data);
      setModuleErrors(payload.errors);
      setStatus(message);
      notify(payload.errors.length ? "Some backend modules did not load" : message, payload.errors.length ? "info" : "success");
    } catch (error) {
      setModuleErrors([]);
      setError(error.sessionExpired ? "Your FastAPI session expired. Refresh the session and sign in again." : error.message);
      setStatus(error.message);
      notify(error.message, "error");
    } finally {
      setIsLoading(false);
    }
  }

  async function mutate(action, message) {
    if (isSaving) return;
    setIsSaving(true);
    setError("");
    setStatus("Saving to FastAPI...");
    try {
      await action();
      await refresh(message);
    } catch (error) {
      setError(error.sessionExpired ? "Your FastAPI session expired. Refresh the session and sign in again." : error.message);
      setStatus(error.message);
      notify(error.message, "error");
    } finally {
      setIsSaving(false);
    }
  }

  useEffect(() => {
    refresh();
  }, [apiBase]);

  return (
    <section className="fastapi-workspace">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>{activeTab === "overview" ? "Live business overview" : `${activeTab[0].toUpperCase()}${activeTab.slice(1)} workspace`}</h2>
            <span className="muted">{status}</span>
          </div>
          <Button onClick={() => refresh()} disabled={busy}>Refresh data</Button>
        </div>
      </div>

      {error && <Alert tone="error" title="Backend data could not load">{error}</Alert>}
      <PartialFailureList errors={moduleErrors} onRetry={() => refresh()} />
      {isLoading && <LoadingBlock title="Loading backend modules" description="Fetching tenant-scoped data from the FastAPI service." />}

      {activeTab === "overview" && <FastApiOverview data={data} />}
      {activeTab === "customers" && <FastApiCustomers apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "products" && <FastApiProducts apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "operations" && <FastApiOperations apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "payments" && <FastApiPayments apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "notifications" && <FastApiNotifications apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "billing" && <FastApiBilling apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "team" && <FastApiTeam apiBase={apiBase} data={data} mutate={mutate} busy={busy} />}
      {activeTab === "audit" && <FastApiAudit data={data} />}
    </section>
  );
}

function emptyData() {
  return {
    customers: [],
    customerGroups: [],
    products: [],
    prices: [],
    suppliers: [],
    inventorySummary: [],
    inventoryBatches: [],
    purchaseOrders: [],
    salesOrders: [],
    payments: [],
    paymentSummary: {},
    notifications: [],
    notificationTemplates: [],
    aiInsights: [],
    aiUsage: {},
    roles: [],
    teamMembers: [],
    auditLogs: [],
    auditSummary: {},
    billing: { plans: [], subscription: null, invoices: [] }
  };
}

function FastApiOverview({ data }) {
  const available = data.inventorySummary.reduce((sum, row) => sum + Number(row.available_quantity || 0), 0);
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Customers" value={data.customers.length} detail="From /customers" />
        <MetricCard label="Products" value={data.products.length} detail="From /products" />
        <MetricCard label="Available stock" value={number(available)} detail="From /inventory/summary" />
        <MetricCard label="Pending payments" value={data.paymentSummary.pending_count || 0} detail="From /payments/summary" />
      </section>
      <section className="split-grid">
        <RecentPanel title="Recent sales" rows={data.salesOrders} render={(row) => `${row.id} | ${currency(row.total_amount)} | ${row.dispatch_status}`} />
        <RecentPanel title="Recent audit" rows={data.auditLogs} render={(row) => `${row.actor_email || "System"} | ${row.action}`} />
      </section>
    </>
  );
}

function RecentPanel({ title, rows, render }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        <span className="muted">{rows.length} rows</span>
      </div>
      <div className="record-grid">
        {rows.slice(0, 5).map((row) => <article className="record-card" key={row.id}><span>{render(row)}</span></article>)}
        {!rows.length && <span className="muted">No backend rows yet.</span>}
      </div>
    </div>
  );
}

function FastApiCustomers({ apiBase, data, mutate, busy }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", location: "", customer_group: "general" });
  const [search, setSearch] = useState("");
  const [editTarget, setEditTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const visibleCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return data.customers;
    return data.customers.filter((customer) => [customer.name, customer.phone, customer.email, customer.location, customer.customer_group]
      .some((value) => String(value || "").toLowerCase().includes(query)));
  }, [data.customers, search]);

  async function submit(event) {
    event.preventDefault();
    await mutate(() => fastApi.createCustomer(apiBase, nullableFields(form)), "Customer created in FastAPI");
    setForm({ name: "", phone: "", email: "", location: "", customer_group: "general" });
  }

  async function saveCustomer() {
    if (!editTarget) return;
    const { id, ...fields } = editTarget;
    await mutate(() => fastApi.updateCustomer(apiBase, id, nullableFields(fields)), "Customer updated in FastAPI");
    setEditTarget(null);
  }

  async function deactivateCustomer() {
    if (!deactivateTarget) return;
    await mutate(() => fastApi.deactivateCustomer(apiBase, deactivateTarget.id), "Customer deactivated in FastAPI");
    setDeactivateTarget(null);
  }

  return (
    <>
      <FormPanel title="Create customer" onSubmit={submit} action="Add customer" busy={busy}>
        <Input label="Name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
        <Input label="Phone" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
        <Input label="Email" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} />
        <Input label="Location" value={form.location} onChange={(value) => setForm({ ...form, location: value })} />
        <Input label="Group" value={form.customer_group} onChange={(value) => setForm({ ...form, customer_group: value })} />
      </FormPanel>
      <section className="panel directory-toolbar">
        <div>
          <h2>Customer directory</h2>
          <span className="muted">{visibleCustomers.length} of {data.customers.length} customers</span>
        </div>
        <label className="filter-control">
          Search
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, phone, email, group..." type="search" />
        </label>
      </section>
      <DataTable
        columns={[
          { key: "name", label: "Name", render: (row) => <strong>{row.name}</strong> },
          { key: "phone", label: "Phone" },
          { key: "email", label: "Email" },
          { key: "customer_group", label: "Group" },
          { key: "payment_status", label: "Payment", render: (row) => <StatusPill value={row.payment_status} /> },
          { key: "is_active", label: "State", render: (row) => <StatusPill value={row.is_active ? "active" : "inactive"} /> },
          {
            key: "actions",
            label: "Actions",
            render: (row) => (
              <div className="row-actions">
                <Button size="sm" disabled={busy} onClick={() => setEditTarget({
                  id: row.id,
                  name: row.name,
                  phone: row.phone || "",
                  email: row.email || "",
                  location: row.location || "",
                  customer_group: row.customer_group || "general",
                  payment_status: row.payment_status || "pending",
                  notification_preference: row.notification_preference || "whatsapp",
                  is_active: row.is_active
                })}>Edit</Button>
                {row.is_active && <Button size="sm" disabled={busy} onClick={() => setDeactivateTarget(row)}>Deactivate</Button>}
              </div>
            )
          }
        ]}
        rows={visibleCustomers}
        empty={search ? "No customers match this search." : "No customers yet."}
      />
      <Dialog
        open={Boolean(editTarget)}
        title="Edit customer"
        description="Changes are saved to the tenant-scoped customer record."
        onClose={() => setEditTarget(null)}
        actions={<><Button onClick={() => setEditTarget(null)}>Cancel</Button><Button variant="primary" disabled={busy || !editTarget?.name?.trim()} onClick={saveCustomer}>Save customer</Button></>}
      >
        {editTarget && <div className="form-grid">
          <Input label="Name" value={editTarget.name} onChange={(value) => setEditTarget({ ...editTarget, name: value })} required />
          <Input label="Phone" value={editTarget.phone} onChange={(value) => setEditTarget({ ...editTarget, phone: value })} />
          <Input label="Email" type="email" value={editTarget.email} onChange={(value) => setEditTarget({ ...editTarget, email: value })} />
          <Input label="Location" value={editTarget.location} onChange={(value) => setEditTarget({ ...editTarget, location: value })} />
          <Input label="Group" value={editTarget.customer_group} onChange={(value) => setEditTarget({ ...editTarget, customer_group: value })} />
          <Select label="Payment" value={editTarget.payment_status} onChange={(value) => setEditTarget({ ...editTarget, payment_status: value })} options={[["pending", "Pending"], ["partial", "Partial"], ["paid", "Paid"], ["overdue", "Overdue"]]} />
          <Select label="Notifications" value={editTarget.notification_preference} onChange={(value) => setEditTarget({ ...editTarget, notification_preference: value })} options={[["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"]]} />
        </div>}
      </Dialog>
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate customer"
        description={`Deactivate ${deactivateTarget?.name || "this customer"}? Historical orders and payments remain available.`}
        confirmLabel="Deactivate"
        onConfirm={deactivateCustomer}
        onCancel={() => setDeactivateTarget(null)}
      />
    </>
  );
}

function FastApiProducts({ apiBase, data, mutate, busy }) {
  const [product, setProduct] = useState({ name: "", grade: "", unit_type: "kg", default_price: "" });
  const [price, setPrice] = useState({ product_id: "", price_date: today, price: "" });
  const [search, setSearch] = useState("");
  const [editTarget, setEditTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return data.products;
    return data.products.filter((item) => [item.name, item.grade, item.unit_type, item.status]
      .some((value) => String(value || "").toLowerCase().includes(query)));
  }, [data.products, search]);
  async function createProduct(event) {
    event.preventDefault();
    await mutate(() => fastApi.createProduct(apiBase, nullableFields({ ...product, default_price: Number(product.default_price || 0) })), "Product created in FastAPI");
    setProduct({ name: "", grade: "", unit_type: "kg", default_price: "" });
  }
  async function createPrice(event) {
    event.preventDefault();
    await mutate(() => fastApi.createDailyPrice(apiBase, { ...price, product_id: price.product_id || data.products[0]?.id, price: Number(price.price || 0) }), "Daily price created in FastAPI");
    setPrice({ product_id: "", price_date: today, price: "" });
  }
  async function saveProduct() {
    if (!editTarget) return;
    const { id, ...fields } = editTarget;
    await mutate(() => fastApi.updateProduct(apiBase, id, { ...nullableFields(fields), default_price: Number(fields.default_price || 0) }), "Product updated in FastAPI");
    setEditTarget(null);
  }
  async function deactivateProduct() {
    if (!deactivateTarget) return;
    await mutate(() => fastApi.deactivateProduct(apiBase, deactivateTarget.id), "Product deactivated in FastAPI");
    setDeactivateTarget(null);
  }
  return (
    <>
      <section className="split-grid">
        <FormPanel title="Create product" onSubmit={createProduct} action="Add product" busy={busy}>
          <Input label="Name" value={product.name} onChange={(value) => setProduct({ ...product, name: value })} required />
          <Input label="Grade" value={product.grade} onChange={(value) => setProduct({ ...product, grade: value })} />
          <Input label="Unit" value={product.unit_type} onChange={(value) => setProduct({ ...product, unit_type: value })} required />
          <Input label="Default price" type="number" value={product.default_price} onChange={(value) => setProduct({ ...product, default_price: value })} />
        </FormPanel>
        <FormPanel title="Create daily price" onSubmit={createPrice} action="Add price" busy={busy}>
          <Select label="Product" value={price.product_id} onChange={(value) => setPrice({ ...price, product_id: value })} options={data.products.map((item) => [item.id, item.name])} />
          <Input label="Date" type="date" value={price.price_date} onChange={(value) => setPrice({ ...price, price_date: value })} required />
          <Input label="Price" type="number" value={price.price} onChange={(value) => setPrice({ ...price, price: value })} required />
        </FormPanel>
      </section>
      <section className="panel directory-toolbar">
        <div>
          <h2>Product catalogue</h2>
          <span className="muted">{visibleProducts.length} of {data.products.length} products</span>
        </div>
        <label className="filter-control">
          Search
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, grade, unit..." type="search" />
        </label>
      </section>
      <DataTable
        columns={[
          { key: "name", label: "Product", render: (row) => <strong>{row.name}</strong> },
          { key: "grade", label: "Grade" },
          { key: "unit_type", label: "Unit" },
          { key: "default_price", label: "Price", render: (row) => currency(row.default_price) },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
          {
            key: "actions",
            label: "Actions",
            render: (row) => <div className="row-actions">
              <Button size="sm" disabled={busy} onClick={() => setEditTarget({ id: row.id, name: row.name, grade: row.grade || "", unit_type: row.unit_type, default_price: row.default_price, status: row.status })}>Edit</Button>
              {row.status !== "inactive" && <Button size="sm" disabled={busy} onClick={() => setDeactivateTarget(row)}>Deactivate</Button>}
            </div>
          }
        ]}
        rows={visibleProducts}
        empty={search ? "No products match this search." : "No products yet."}
      />
      <Dialog
        open={Boolean(editTarget)}
        title="Edit product"
        description="Update catalogue pricing and availability."
        onClose={() => setEditTarget(null)}
        actions={<><Button onClick={() => setEditTarget(null)}>Cancel</Button><Button variant="primary" disabled={busy || !editTarget?.name?.trim()} onClick={saveProduct}>Save product</Button></>}
      >
        {editTarget && <div className="form-grid">
          <Input label="Name" value={editTarget.name} onChange={(value) => setEditTarget({ ...editTarget, name: value })} required />
          <Input label="Grade" value={editTarget.grade} onChange={(value) => setEditTarget({ ...editTarget, grade: value })} />
          <Input label="Unit" value={editTarget.unit_type} onChange={(value) => setEditTarget({ ...editTarget, unit_type: value })} required />
          <Input label="Default price" type="number" value={editTarget.default_price} onChange={(value) => setEditTarget({ ...editTarget, default_price: value })} />
          <Select label="Status" value={editTarget.status} onChange={(value) => setEditTarget({ ...editTarget, status: value })} options={[["active", "Active"], ["inactive", "Inactive"]]} />
        </div>}
      </Dialog>
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate product"
        description={`Deactivate ${deactivateTarget?.name || "this product"}? Existing inventory and order history will be retained.`}
        confirmLabel="Deactivate"
        onConfirm={deactivateProduct}
        onCancel={() => setDeactivateTarget(null)}
      />
    </>
  );
}

function FastApiOperations({ apiBase, data, mutate, busy }) {
  const [supplier, setSupplier] = useState({ name: "", phone: "", location: "" });
  const [batch, setBatch] = useState({ product_id: "", supplier_id: "", quantity: "", warehouse_location: "main", quality_grade: "" });
  const [purchase, setPurchase] = useState({ supplier_id: "", product_id: "", quantity: "", price_per_unit: "", purchase_date: today, warehouse_location: "main" });
  const [sale, setSale] = useState({ customer_id: "", product_id: "", quantity: "", price_per_unit: "", order_date: today, payment_status: "pending" });
  const [dispatchTarget, setDispatchTarget] = useState(null);
  async function createSupplier(event) {
    event.preventDefault();
    await mutate(() => fastApi.createSupplier(apiBase, nullableFields(supplier)), "Supplier created in FastAPI");
    setSupplier({ name: "", phone: "", location: "" });
  }
  async function createBatch(event) {
    event.preventDefault();
    await mutate(() => fastApi.createInventoryBatch(apiBase, nullableFields({ ...batch, product_id: batch.product_id || data.products[0]?.id, supplier_id: batch.supplier_id || null, quantity: Number(batch.quantity || 0) })), "Inventory batch created in FastAPI");
    setBatch({ product_id: "", supplier_id: "", quantity: "", warehouse_location: "main", quality_grade: "" });
  }
  async function createPurchase(event) {
    event.preventDefault();
    await mutate(() => fastApi.createPurchaseOrder(apiBase, {
      supplier_id: purchase.supplier_id || data.suppliers[0]?.id,
      purchase_date: purchase.purchase_date,
      items: [{
        product_id: purchase.product_id || data.products[0]?.id,
        quantity: Number(purchase.quantity || 0),
        price_per_unit: Number(purchase.price_per_unit || 0),
        warehouse_location: purchase.warehouse_location || "main"
      }]
    }), "Purchase order created in FastAPI");
    setPurchase({ supplier_id: "", product_id: "", quantity: "", price_per_unit: "", purchase_date: today, warehouse_location: "main" });
  }
  async function createSale(event) {
    event.preventDefault();
    await mutate(() => fastApi.createSalesOrder(apiBase, {
      customer_id: sale.customer_id || data.customers[0]?.id,
      order_date: sale.order_date,
      payment_status: sale.payment_status,
      items: [{ product_id: sale.product_id || data.products[0]?.id, quantity: Number(sale.quantity || 0), price_per_unit: Number(sale.price_per_unit || 0) }]
    }), "Sales order created in FastAPI");
    setSale({ customer_id: "", product_id: "", quantity: "", price_per_unit: "", order_date: today, payment_status: "pending" });
  }
  async function dispatchOrder() {
    if (!dispatchTarget) return;
    await mutate(() => fastApi.dispatchSalesOrder(apiBase, dispatchTarget.id), "Sales order dispatched and inventory updated");
    setDispatchTarget(null);
  }
  async function markOrderPaid(order) {
    await mutate(() => fastApi.updateSalesPayment(apiBase, order.id, "paid"), "Sales order marked paid");
  }
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Suppliers" value={data.suppliers.length} detail="From /suppliers" />
        <MetricCard label="Inventory batches" value={data.inventoryBatches.length} detail="From /inventory/batches" />
        <MetricCard label="Purchases" value={data.purchaseOrders.length} detail="From /purchase-orders" />
        <MetricCard label="Sales" value={data.salesOrders.length} detail="From /sales-orders" />
      </section>
      <section className="dashboard-grid">
        <FormPanel title="Create supplier" onSubmit={createSupplier} action="Add supplier" busy={busy}>
          <Input label="Name" value={supplier.name} onChange={(value) => setSupplier({ ...supplier, name: value })} required />
          <Input label="Phone" value={supplier.phone} onChange={(value) => setSupplier({ ...supplier, phone: value })} />
          <Input label="Location" value={supplier.location} onChange={(value) => setSupplier({ ...supplier, location: value })} />
        </FormPanel>
        <FormPanel title="Create inventory batch" onSubmit={createBatch} action="Add batch" busy={busy}>
          <Select label="Product" value={batch.product_id} onChange={(value) => setBatch({ ...batch, product_id: value })} options={data.products.map((item) => [item.id, item.name])} />
          <Select label="Supplier" value={batch.supplier_id} onChange={(value) => setBatch({ ...batch, supplier_id: value })} options={data.suppliers.map((item) => [item.id, item.name])} includeBlank />
          <Input label="Quantity" type="number" value={batch.quantity} onChange={(value) => setBatch({ ...batch, quantity: value })} required />
          <Input label="Warehouse" value={batch.warehouse_location} onChange={(value) => setBatch({ ...batch, warehouse_location: value })} />
        </FormPanel>
        <FormPanel title="Create purchase order" onSubmit={createPurchase} action="Add purchase" busy={busy}>
          <Select label="Supplier" value={purchase.supplier_id} onChange={(value) => setPurchase({ ...purchase, supplier_id: value })} options={data.suppliers.map((item) => [item.id, item.name])} />
          <Select label="Product" value={purchase.product_id} onChange={(value) => setPurchase({ ...purchase, product_id: value })} options={data.products.map((item) => [item.id, item.name])} />
          <Input label="Quantity" type="number" value={purchase.quantity} onChange={(value) => setPurchase({ ...purchase, quantity: value })} required />
          <Input label="Unit price" type="number" value={purchase.price_per_unit} onChange={(value) => setPurchase({ ...purchase, price_per_unit: value })} required />
          <Input label="Warehouse" value={purchase.warehouse_location} onChange={(value) => setPurchase({ ...purchase, warehouse_location: value })} />
        </FormPanel>
        <FormPanel title="Create sales order" onSubmit={createSale} action="Add sale" busy={busy}>
          <Select label="Customer" value={sale.customer_id} onChange={(value) => setSale({ ...sale, customer_id: value })} options={data.customers.map((item) => [item.id, item.name])} />
          <Select label="Product" value={sale.product_id} onChange={(value) => setSale({ ...sale, product_id: value })} options={data.products.map((item) => [item.id, item.name])} />
          <Input label="Quantity" type="number" value={sale.quantity} onChange={(value) => setSale({ ...sale, quantity: value })} required />
          <Input label="Unit price" type="number" value={sale.price_per_unit} onChange={(value) => setSale({ ...sale, price_per_unit: value })} required />
        </FormPanel>
        <div className="panel">
          <div className="panel-head"><h2>Inventory summary</h2><span className="muted">Backend calculated</span></div>
          <div className="record-grid">
            {data.inventorySummary.map((row) => <article className="record-card" key={row.product_id}><strong>{row.product_name}</strong><span>{number(row.available_quantity)} {row.unit_type} available</span></article>)}
          </div>
        </div>
      </section>
      <DataTable
        columns={[
          { key: "id", label: "Sales order", render: (row) => <strong>{String(row.id).slice(0, 8)}</strong> },
          { key: "customer_id", label: "Customer", render: (row) => data.customers.find((customer) => customer.id === row.customer_id)?.name || "Unknown" },
          { key: "total_amount", label: "Total", render: (row) => currency(row.total_amount) },
          { key: "payment_status", label: "Payment", render: (row) => <StatusPill value={row.payment_status} /> },
          { key: "dispatch_status", label: "Dispatch", render: (row) => <StatusPill value={row.dispatch_status} /> },
          {
            key: "actions",
            label: "Actions",
            render: (row) => <div className="row-actions">
              {row.dispatch_status !== "dispatched" && <Button size="sm" disabled={busy} onClick={() => setDispatchTarget(row)}>Dispatch</Button>}
              {row.payment_status !== "paid" && <Button size="sm" disabled={busy} onClick={() => markOrderPaid(row)}>Mark paid</Button>}
              {row.dispatch_status === "dispatched" && row.payment_status === "paid" && <span className="muted">Complete</span>}
            </div>
          }
        ]}
        rows={data.salesOrders}
      />
      <ConfirmDialog
        open={Boolean(dispatchTarget)}
        title="Dispatch sales order"
        description="This will consume the reserved inventory and mark the shipment in transit."
        confirmLabel="Dispatch order"
        onConfirm={dispatchOrder}
        onCancel={() => setDispatchTarget(null)}
      >
        {dispatchTarget && <p className="summary-text">Order {String(dispatchTarget.id).slice(0, 8)} · {currency(dispatchTarget.total_amount)}</p>}
      </ConfirmDialog>
    </>
  );
}

function FastApiPayments({ apiBase, data, mutate, busy }) {
  const [form, setForm] = useState({ party_type: "customer", party_id: "", amount_due: "", amount_paid: "", due_date: "", payment_mode: "bank" });
  const parties = form.party_type === "customer" ? data.customers : data.suppliers;
  async function submit(event) {
    event.preventDefault();
    await mutate(() => fastApi.createPayment(apiBase, nullableFields({ ...form, party_id: form.party_id || parties[0]?.id, amount_due: Number(form.amount_due || 0), amount_paid: Number(form.amount_paid || 0) })), "Payment created in FastAPI");
    setForm({ party_type: "customer", party_id: "", amount_due: "", amount_paid: "", due_date: "", payment_mode: "bank" });
  }
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Total due" value={currency(data.paymentSummary.total_due)} detail="Backend summary" />
        <MetricCard label="Total paid" value={currency(data.paymentSummary.total_paid)} detail="Backend summary" />
        <MetricCard label="Pending" value={currency(data.paymentSummary.total_pending)} detail={`${data.paymentSummary.pending_count || 0} rows`} />
        <MetricCard label="Overdue" value={data.paymentSummary.overdue_count || 0} detail="Needs follow-up" />
      </section>
      <FormPanel title="Create payment" onSubmit={submit} action="Add payment" busy={busy}>
        <Select label="Party type" value={form.party_type} onChange={(value) => setForm({ ...form, party_type: value, party_id: "" })} options={[["customer", "Customer"], ["supplier", "Supplier"]]} />
        <Select label="Party" value={form.party_id} onChange={(value) => setForm({ ...form, party_id: value })} options={parties.map((item) => [item.id, item.name])} />
        <Input label="Amount due" type="number" value={form.amount_due} onChange={(value) => setForm({ ...form, amount_due: value })} required />
        <Input label="Amount paid" type="number" value={form.amount_paid} onChange={(value) => setForm({ ...form, amount_paid: value })} />
        <Input label="Due date" type="date" value={form.due_date} onChange={(value) => setForm({ ...form, due_date: value })} />
      </FormPanel>
      <DataTable
        columns={[
          { key: "party_type", label: "Party type" },
          { key: "amount_due", label: "Due", render: (row) => currency(row.amount_due) },
          { key: "amount_paid", label: "Paid", render: (row) => currency(row.amount_paid) },
          { key: "due_date", label: "Due date" },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> }
        ]}
        rows={data.payments}
      />
    </>
  );
}

function FastApiNotifications({ apiBase, data, mutate, busy }) {
  const groups = useMemo(() => Array.from(new Set(data.customers.map((customer) => customer.customer_group || "general"))), [data.customers]);
  const [form, setForm] = useState({ channel: "whatsapp", audience: "all_customers", customer_group: "", message: "" });
  const [selectedInsightId, setSelectedInsightId] = useState("");
  const [approvalTarget, setApprovalTarget] = useState(null);
  const [notificationAction, setNotificationAction] = useState(null);
  async function generate() {
    await mutate(async () => {
      const insight = await fastApi.generateAiMessage(apiBase, "price_message");
      setSelectedInsightId(insight.id);
      setForm((current) => ({ ...current, message: insight.generated_text }));
    }, "AI message generated from FastAPI");
  }
  async function submit(event) {
    event.preventDefault();
    await mutate(() => fastApi.createNotification(apiBase, nullableFields({
      ...form,
      customer_group: form.audience === "customer_group" ? form.customer_group || groups[0] : null,
      ai_insight_id: selectedInsightId || null
    })), "Notification draft created in FastAPI");
    setForm({ channel: "whatsapp", audience: "all_customers", customer_group: "", message: "" });
    setSelectedInsightId("");
  }
  async function approveInsight(insightId) {
    await mutate(() => fastApi.approveAiInsight(apiBase, insightId), "AI insight approved");
    setApprovalTarget(null);
  }
  async function runNotificationAction() {
    if (!notificationAction) return;
    const { kind, notification } = notificationAction;
    if (kind === "approve") await mutate(() => fastApi.approveNotification(apiBase, notification.id), "Notification approved for delivery");
    if (kind === "queue") await mutate(() => fastApi.queueNotification(apiBase, notification.id), "Notification queued for delivery");
    if (kind === "retry") await mutate(() => fastApi.retryNotification(apiBase, notification.id), "Failed recipients queued for retry");
    setNotificationAction(null);
  }
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="AI generations" value={data.aiUsage.total_generations || 0} detail="Tracked by backend" />
        <MetricCard label="Approved" value={data.aiUsage.approved_generations || 0} detail="User reviewed" />
        <MetricCard label="Estimated tokens" value={number(data.aiUsage.estimated_tokens || 0)} detail="Input + output" />
        <MetricCard label="Estimated cost" value={`$${Number(data.aiUsage.estimated_cost_usd || 0).toFixed(4)}`} detail="Provider estimate" />
      </section>
      <FormPanel title="Create notification" onSubmit={submit} action="Save draft" busy={busy}>
        <SelectField label="Channel" value={form.channel} onChange={(value) => setForm({ ...form, channel: value })} options={[["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"]]} />
        <SelectField label="Audience" value={form.audience} onChange={(value) => setForm({ ...form, audience: value })} options={[["all_customers", "All customers"], ["customer_group", "Customer group"]]} />
        {form.audience === "customer_group" && <SelectField label="Group" value={form.customer_group} onChange={(value) => setForm({ ...form, customer_group: value })} options={groups.map((group) => [group, group])} />}
        {data.aiInsights.length > 0 && <SelectField label="AI draft" value={selectedInsightId} onChange={(value) => {
          const insight = data.aiInsights.find((item) => item.id === value);
          setSelectedInsightId(value);
          if (insight) setForm({ ...form, message: insight.generated_text });
        }} options={data.aiInsights.map((insight) => [insight.id, `${insight.insight_type} | ${insight.prompt_version} | ${insight.status}`])} />}
        <TextAreaField label="Message" value={form.message} onChange={(value) => setForm({ ...form, message: value })} required hint="Review and edit AI drafts before saving or approving." />
        <div className="toolbar full-span">
          <Button onClick={generate} disabled={busy}>Generate AI draft</Button>
        </div>
      </FormPanel>
      <DataTable
        columns={[
          { key: "channel", label: "Channel" },
          { key: "audience", label: "Audience" },
          { key: "recipient_count", label: "Recipients" },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
          { key: "message", label: "Message" },
          {
            key: "actions",
            label: "Actions",
            render: (row) => <div className="row-actions">
              {row.status === "draft" && <Button size="sm" disabled={busy} onClick={() => setNotificationAction({ kind: "approve", notification: row })}>Approve</Button>}
              {row.status === "approved" && <Button size="sm" variant="primary" disabled={busy} onClick={() => setNotificationAction({ kind: "queue", notification: row })}>Send</Button>}
              {row.status === "failed" && <Button size="sm" disabled={busy} onClick={() => setNotificationAction({ kind: "retry", notification: row })}>Retry failed</Button>}
              {["queued", "sent"].includes(row.status) && <span className="muted">{row.status === "queued" ? "Delivery queued" : "Delivered"}</span>}
            </div>
          }
        ]}
        rows={data.notifications}
      />
      <section className="panel">
        <div className="panel-head">
          <h2>AI governance</h2>
          <span className="muted">Prompt versions, confidence, cost, and approval state</span>
        </div>
        <DataTable
          columns={[
            { key: "insight_type", label: "Type", render: (row) => <strong>{row.insight_type}</strong> },
            { key: "prompt_version", label: "Prompt", render: (row) => `${row.prompt_key} ${row.prompt_version}` },
            { key: "provider", label: "Provider", render: (row) => `${row.provider}${row.model ? ` / ${row.model}` : ""}` },
            { key: "confidence_score", label: "Confidence", render: (row) => `${Math.round(Number(row.confidence_score || 0) * 100)}%` },
            { key: "estimated_cost_usd", label: "Cost", render: (row) => `$${Number(row.estimated_cost_usd || 0).toFixed(4)}` },
            { key: "status", label: "Status", render: (row) => <StatusPill value={row.approved_at ? "approved" : row.status} /> },
            { key: "approve", label: "Review", render: (row) => row.approved_at ? "Approved" : <Button size="sm" disabled={busy} onClick={() => setApprovalTarget(row)}>Approve</Button> }
          ]}
          rows={data.aiInsights}
          empty="No AI generations yet."
        />
      </section>
      <ConfirmDialog
        open={Boolean(approvalTarget)}
        title="Approve AI insight"
        description="Approval records that a person reviewed this generated message."
        confirmLabel="Approve"
        onConfirm={() => approvalTarget && approveInsight(approvalTarget.id)}
        onCancel={() => setApprovalTarget(null)}
      >
        <p className="summary-text">{approvalTarget?.generated_text}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(notificationAction)}
        title={notificationAction?.kind === "approve" ? "Approve notification" : notificationAction?.kind === "retry" ? "Retry failed recipients" : "Send notification"}
        description={notificationAction?.kind === "approve"
          ? "Approval confirms that the audience and message have been reviewed."
          : notificationAction?.kind === "retry"
            ? "Only recipients whose previous delivery failed will be queued again."
            : "The notification will be placed on the durable delivery queue."}
        confirmLabel={notificationAction?.kind === "approve" ? "Approve" : notificationAction?.kind === "retry" ? "Retry failed" : "Queue delivery"}
        onConfirm={runNotificationAction}
        onCancel={() => setNotificationAction(null)}
      >
        <p className="summary-text">{notificationAction?.notification?.message}</p>
      </ConfirmDialog>
    </>
  );
}

function FastApiBilling({ apiBase, data, mutate, busy }) {
  const paidPlans = (data.billing?.plans || []).filter((plan) => plan.key !== "free");
  const [planKey, setPlanKey] = useState(paidPlans[0]?.key || "starter");
  const subscription = data.billing?.subscription;
  const invoices = data.billing?.invoices || [];
  const selectedPlan = paidPlans.find((plan) => plan.key === planKey) || paidPlans[0];

  async function checkout() {
    await mutate(async () => {
      const session = await fastApi.startBillingCheckout(apiBase, planKey);
      if (session.provider === "mock") {
        await fastApi.completeBillingCheckout(apiBase, session.provider_session_id);
      } else {
        window.location.assign(session.checkout_url);
      }
    }, "Billing checkout completed");
  }

  async function changePlan() {
    await mutate(() => fastApi.changeBillingPlan(apiBase, planKey), "Billing plan changed");
  }

  async function cancelSubscription() {
    await mutate(() => fastApi.cancelBillingSubscription(apiBase), "Subscription cancellation scheduled");
  }

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Current plan" value={subscription?.plan_key || "free"} detail={subscription?.status || "No paid subscription"} />
        <MetricCard label="Renewal" value={subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : "Not set"} detail={subscription?.cancel_at_period_end ? "Canceling" : "Billing period"} />
        <MetricCard label="Invoices" value={invoices.length} detail="Latest billing records" />
        <MetricCard label="Open balance" value={currency(invoices.filter((invoice) => invoice.status !== "paid").reduce((sum, invoice) => sum + Number(invoice.amount_due || 0) - Number(invoice.amount_paid || 0), 0))} detail="Unpaid amount" />
      </section>

      <section className="split-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>Subscription control</h2>
            <StatusPill value={subscription?.status || "free"} />
          </div>
          <div className="form-grid single-form-grid">
            <Select label="Plan" value={planKey} onChange={setPlanKey} options={paidPlans.map((plan) => [plan.key, `${plan.name} - ${plan.currency} ${(plan.monthly_price_cents / 100).toLocaleString("en-IN")}/mo`])} />
            <div className="toolbar full-span">
              <Button variant="primary" disabled={busy} onClick={subscription ? changePlan : checkout}>{subscription ? "Change plan" : "Start checkout"}</Button>
              {subscription && <Button disabled={busy} onClick={cancelSubscription}>Cancel at period end</Button>}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Selected plan limits</h2>
            <span className="muted">Billing drives tenant limits</span>
          </div>
          <div className="record-grid">
            {Object.entries(selectedPlan?.limits || {}).map(([resource, limit]) => (
              <article className="record-card" key={resource}>
                <strong>{resource.replaceAll("_", " ")}</strong>
                <span>{limit ?? "Unlimited"}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <DataTable
        caption="Billing invoices"
        columns={[
          { key: "provider_invoice_id", label: "Invoice", render: (row) => <strong>{row.provider_invoice_id || row.id}</strong> },
          { key: "amount_due", label: "Due", render: (row) => currency(row.amount_due) },
          { key: "amount_paid", label: "Paid", render: (row) => currency(row.amount_paid) },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
          { key: "created_at", label: "Created", render: (row) => new Date(row.created_at).toLocaleDateString() }
        ]}
        rows={invoices}
        empty="No invoices yet."
      />
    </>
  );
}

function FastApiTeam({ apiBase, data, mutate, busy }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role_key: "staff" });
  async function submit(event) {
    event.preventDefault();
    await mutate(() => fastApi.createTeamMember(apiBase, nullableFields(form)), "Team member created in FastAPI");
    setForm({ name: "", email: "", phone: "", password: "", role_key: "staff" });
  }
  return (
    <>
      <FormPanel title="Create team member" onSubmit={submit} action="Add employee" busy={busy}>
        <Input label="Name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} required />
        <Input label="Email" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} required />
        <Input label="Phone" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
        <Input label="Password" type="password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} required />
        <Select label="Role" value={form.role_key} onChange={(value) => setForm({ ...form, role_key: value })} options={(data.roles.length ? data.roles : [{ key: "staff", name: "Staff" }]).map((role) => [role.key, role.name])} />
      </FormPanel>
      <DataTable
        columns={[
          { key: "name", label: "Name", render: (row) => <strong>{row.name}</strong> },
          { key: "email", label: "Email" },
          { key: "role_name", label: "Role" },
          { key: "invitation_status", label: "Status", render: (row) => <StatusPill value={row.invitation_status} /> }
        ]}
        rows={data.teamMembers}
      />
    </>
  );
}

function FastApiAudit({ data }) {
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Audit rows" value={data.auditSummary.total || data.auditLogs.length} detail="From /audit-logs" />
        <MetricCard label="Customers" value={data.auditSummary.by_entity_type?.customers || 0} detail="Customer events" />
        <MetricCard label="Payments" value={data.auditSummary.by_entity_type?.payments || 0} detail="Payment events" />
        <MetricCard label="Notifications" value={data.auditSummary.by_entity_type?.notifications || 0} detail="Notification events" />
      </section>
      <DataTable
        columns={[
          { key: "created_at", label: "Time" },
          { key: "actor_email", label: "Actor" },
          { key: "action", label: "Action" },
          { key: "entity_type", label: "Entity" }
        ]}
        rows={data.auditLogs}
      />
    </>
  );
}

function FormPanel({ title, children, onSubmit, action, busy = false }) {
  return (
    <form className="panel" onSubmit={onSubmit}>
      <div className="panel-head">
        <h2>{title}</h2>
        <Button variant="primary" type="submit" disabled={busy}>{action}</Button>
      </div>
      <div className="form-grid">{children}</div>
    </form>
  );
}

function Input({ label, value, onChange, type = "text", required = false }) {
  return <TextField label={label} type={type} value={value} onChange={onChange} required={required} />;
}

function Select({ label, value, onChange, options, includeBlank = false }) {
  return <SelectField label={label} value={value} onChange={onChange} options={options} includeBlank={includeBlank} />;
}

function nullableFields(input) {
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, value === "" ? null : value]));
}
