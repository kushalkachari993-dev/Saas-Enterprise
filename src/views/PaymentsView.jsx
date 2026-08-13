import { useMemo, useState } from "react";
import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { demoApi } from "../services/demoApi.js";
import { currency } from "../lib/format.js";
import { Dialog } from "../design-system/Dialog.jsx";
import { Button } from "../design-system/Button.jsx";
import { BellRing, Eye, Plus } from "lucide-react";

export function PaymentsView({ tenant, runMutation, onNavigate, navigationContext }) {
  const [form, setForm] = useState({ party: "", type: "Customer", due: "", paid: "", dueDate: "", mode: "Bank" });
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(navigationContext?.paymentStatus || "Open");
  const [selectedPayment, setSelectedPayment] = useState(null);
  const totalDue = tenant.payments.reduce((sum, item) => sum + Number(item.due || 0), 0);
  const totalPaid = tenant.payments.reduce((sum, item) => sum + Number(item.paid || 0), 0);
  const payments = useMemo(() => tenant.payments.filter((payment) => {
    const matchesQuery = payment.party.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "All" || (statusFilter === "Open" ? payment.status !== "Paid" : payment.status === statusFilter);
    return matchesQuery && matchesStatus;
  }), [tenant.payments, query, statusFilter]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    await runMutation(() => demoApi.createPayment({ tenantId: tenant.id, ...form }), "Payment row added");
    setForm({ party: "", type: "Customer", due: "", paid: "", dueDate: "", mode: "Bank" });
    setShowForm(false);
  }

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Amount due" value={currency(totalDue)} detail="Ledger receivables/payables" />
        <MetricCard label="Amount paid" value={currency(totalPaid)} detail="Collected or settled" />
        <MetricCard label="Outstanding" value={currency(totalDue - totalPaid)} detail="Needs follow-up" />
        <MetricCard label="Overdue" value={tenant.payments.filter((item) => item.status === "Overdue").length} detail="AI reminder candidates" />
      </section>

      {showForm && <section className="panel">
        <div className="panel-head">
          <div>
            <p className="section-kicker">Ledger entry</p>
            <h2>Record payment</h2>
          </div>
          <button className="secondary-button" type="button" onClick={() => setShowForm(false)}>Cancel</button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>Party<input value={form.party} onChange={(event) => update("party", event.target.value)} required /></label>
          <label>Type<select value={form.type} onChange={(event) => update("type", event.target.value)}><option>Customer</option><option>Supplier</option></select></label>
          <label>Amount due<input type="number" value={form.due} onChange={(event) => update("due", event.target.value)} /></label>
          <label>Amount paid<input type="number" value={form.paid} onChange={(event) => update("paid", event.target.value)} /></label>
          <label>Due date<input type="date" value={form.dueDate} onChange={(event) => update("dueDate", event.target.value)} /></label>
          <label>Mode<select value={form.mode} onChange={(event) => update("mode", event.target.value)}><option>Bank</option><option>Cash</option><option>UPI</option></select></label>
          <div className="toolbar full-span">
            <span className="muted">Partial payments stay visible for follow-up.</span>
            <button className="primary-button" type="submit">Record payment</button>
          </div>
        </form>
      </section>}

      <div className="toolbar records-toolbar">
        <div className="record-filters">
          <input className="search-input" aria-label="Search payments" placeholder="Search by party" value={query} onChange={(event) => setQuery(event.target.value)} />
          <label className="filter-control compact-filter">Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option>Open</option><option>All</option><option>Pending</option><option>Partial</option><option>Overdue</option><option>Paid</option>
            </select>
          </label>
        </div>
        <div className="record-actions">
          <span className="muted">{payments.length} ledger entries</span>
          <Button variant="primary" icon={Plus} onClick={() => setShowForm(true)}>Record payment</Button>
        </div>
      </div>
      <DataTable
        caption="Payment ledger"
        columns={[
          { key: "party", label: "Party", render: (row) => <strong>{row.party}</strong> },
          { key: "type", label: "Type" },
          { key: "due", label: "Due", render: (row) => currency(row.due) },
          { key: "paid", label: "Paid", render: (row) => currency(row.paid) },
          { key: "balance", label: "Balance", render: (row) => currency(Number(row.due || 0) - Number(row.paid || 0)) },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
          { key: "actions", label: "", render: (row) => <Button size="sm" icon={Eye} onClick={() => setSelectedPayment(row)}>Review</Button> }
        ]}
        rows={payments}
        empty="No payments match these filters."
      />

      <Dialog
        open={Boolean(selectedPayment)}
        title={selectedPayment?.party || "Payment"}
        description="Payment follow-up"
        onClose={() => setSelectedPayment(null)}
        actions={<><Button onClick={() => setSelectedPayment(null)}>Close</Button><Button variant="primary" icon={BellRing} onClick={() => { const payment = selectedPayment; setSelectedPayment(null); onNavigate?.("notifications", { reminderPayment: payment }); }}>Create reminder</Button></>}
      >
        {selectedPayment && (
          <div className="detail-stack">
            <div className="detail-summary">
              <span><small>Amount due</small><strong>{currency(selectedPayment.due)}</strong></span>
              <span><small>Amount paid</small><strong>{currency(selectedPayment.paid)}</strong></span>
              <span><small>Outstanding</small><strong>{currency(Number(selectedPayment.due || 0) - Number(selectedPayment.paid || 0))}</strong></span>
              <span><small>Due date</small><strong>{selectedPayment.dueDate || "Not set"}</strong></span>
            </div>
            <div className="ds-alert ds-alert-warning">
              <BellRing size={18} aria-hidden="true" />
              <div><strong>Suggested next action</strong><p>Send a concise reminder with the outstanding balance and due date, then log the response against this customer.</p></div>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
