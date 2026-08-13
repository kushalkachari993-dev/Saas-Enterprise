import { useMemo, useState } from "react";
import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { demoApi } from "../services/demoApi.js";
import { currency, customerGroupName } from "../lib/format.js";
import { Dialog } from "../design-system/Dialog.jsx";
import { Button } from "../design-system/Button.jsx";
import { Eye, Plus, Users } from "lucide-react";

export function CustomersView({ tenant, runMutation, onNavigate }) {
  const [query, setQuery] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [form, setForm] = useState({ name: "", phone: "", location: "", group: "general" });
  const customers = useMemo(() => tenant.customers.filter((customer) => {
    const matchesQuery = `${customer.name} ${customer.phone} ${customer.location}`.toLowerCase().includes(query.toLowerCase());
    const matchesPayment = paymentFilter === "All" || customer.payment === paymentFilter;
    return matchesQuery && matchesPayment;
  }), [tenant.customers, query, paymentFilter]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    await runMutation(() => demoApi.createCustomer({ tenantId: tenant.id, ...form }), "Customer added");
    setForm({ name: "", phone: "", location: "", group: "general" });
    setShowForm(false);
  }

  const customerOrders = selectedCustomer ? tenant.orders.filter((order) => order.customer === selectedCustomer.name) : [];
  const customerPayments = selectedCustomer ? tenant.payments.filter((payment) => payment.party === selectedCustomer.name) : [];

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Customers" value={tenant.customers.length} detail="Tenant-scoped records" />
        <MetricCard label="Groups" value={new Set(tenant.customers.map(customerGroupName)).size} detail="CRM segments" />
        <MetricCard label="Total purchase" value={currency(tenant.customers.reduce((sum, customer) => sum + Number(customer.totalPurchase || 0), 0))} detail="Historical value" />
        <MetricCard label="Plan usage" value={tenant.usage.customers} detail={`${tenant.plan} plan`} />
      </section>

      {showForm && <section className="panel">
        <div className="panel-head">
          <div>
            <p className="section-kicker">New relationship</p>
            <h2>Add customer</h2>
          </div>
          <button className="secondary-button" type="button" onClick={() => setShowForm(false)}>Cancel</button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>Name<input value={form.name} onChange={(event) => update("name", event.target.value)} required /></label>
          <label>Phone<input value={form.phone} onChange={(event) => update("phone", event.target.value)} /></label>
          <label>Location<input value={form.location} onChange={(event) => update("location", event.target.value)} /></label>
          <label>Group<input value={form.group} onChange={(event) => update("group", event.target.value)} /></label>
          <div className="toolbar full-span">
            <span className="muted">Customer records stay tenant locked.</span>
            <button className="primary-button" type="submit">Add customer</button>
          </div>
        </form>
      </section>}

      <section className="view-host">
        <div className="toolbar records-toolbar">
          <div className="record-filters">
            <input className="search-input" aria-label="Search customers" placeholder="Search customers" value={query} onChange={(event) => setQuery(event.target.value)} />
            <label className="filter-control compact-filter">Payment
              <select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
                <option>All</option><option>Current</option><option>Pending</option><option>Overdue</option>
              </select>
            </label>
          </div>
          <div className="record-actions">
            <span className="muted">{customers.length} of {tenant.customers.length} customers</span>
            <Button variant="primary" icon={Plus} onClick={() => setShowForm(true)}>Add customer</Button>
          </div>
        </div>
        <DataTable
          caption="Customer directory"
          columns={[
            { key: "name", label: "Name", render: (row) => <strong>{row.name}</strong> },
            { key: "phone", label: "Phone" },
            { key: "location", label: "Location" },
            { key: "group", label: "Group", render: customerGroupName },
            { key: "payment", label: "Payment" },
            { key: "actions", label: "", render: (row) => <Button size="sm" icon={Eye} onClick={() => setSelectedCustomer(row)}>View</Button> }
          ]}
          rows={customers}
          empty="No customers match these filters."
        />
      </section>

      <Dialog
        open={Boolean(selectedCustomer)}
        title={selectedCustomer?.name || "Customer"}
        description="Relationship overview"
        onClose={() => setSelectedCustomer(null)}
        actions={<><Button onClick={() => setSelectedCustomer(null)}>Close</Button><Button variant="primary" onClick={() => { setSelectedCustomer(null); onNavigate?.("payments"); }}>Review payments</Button></>}
      >
        {selectedCustomer && (
          <div className="detail-stack">
            <div className="detail-summary">
              <span><small>Phone</small><strong>{selectedCustomer.phone || "Not provided"}</strong></span>
              <span><small>Location</small><strong>{selectedCustomer.location || "Not provided"}</strong></span>
              <span><small>Preferred channel</small><strong>{selectedCustomer.preference || "Not set"}</strong></span>
              <span><small>Lifetime purchase</small><strong>{currency(selectedCustomer.totalPurchase || 0)}</strong></span>
            </div>
            <section>
              <div className="detail-heading"><Users size={17} aria-hidden="true" /><h3>Recent activity</h3></div>
              <div className="detail-activity">
                <span><strong>{customerOrders.length}</strong> orders</span>
                <span><strong>{customerPayments.length}</strong> payment records</span>
                <span><strong>{selectedCustomer.payment || "Unknown"}</strong> payment health</span>
              </div>
            </section>
          </div>
        )}
      </Dialog>
    </>
  );
}
