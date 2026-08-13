import { useMemo, useState } from "react";
import { ArrowRight, ClipboardCheck, Eye, PackageCheck, Truck } from "lucide-react";
import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { Button } from "../design-system/Button.jsx";
import { Dialog } from "../design-system/Dialog.jsx";
import { currency, number } from "../lib/format.js";
import { demoApi } from "../services/demoApi.js";

const fulfilmentStages = ["Confirmed", "Reserved", "Packed", "Dispatched", "Delivered"];

function orderStage(order) {
  if (order.fulfilmentStage) return order.fulfilmentStage;
  if (order.delivery === "Delivered") return "Delivered";
  if (order.delivery === "In transit" || order.dispatch === "Dispatched") return "Dispatched";
  if (["Packed", "Ready"].includes(order.dispatch)) return "Packed";
  if (order.dispatch === "Reserved") return "Reserved";
  return "Confirmed";
}

export function OperationsView({ tenant, runMutation, navigationContext }) {
  const [orderFilter, setOrderFilter] = useState(navigationContext?.orderStatus || "All orders");
  const [query, setQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(() => tenant.orders.find((order) => order.id === navigationContext?.orderId) || null);
  const orders = useMemo(() => tenant.orders.filter((order) => {
    const stage = orderStage(order);
    const matchesQuery = `${order.id} ${order.customer} ${order.product}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = orderFilter === "All orders"
      || (orderFilter === "Open" && stage !== "Delivered")
      || (orderFilter === "Delayed" && order.dispatch === "Delayed")
      || stage === orderFilter;
    return matchesQuery && matchesStatus;
  }), [tenant.orders, query, orderFilter]);

  async function advanceOrder() {
    if (!selectedOrder) return;
    const currentIndex = fulfilmentStages.indexOf(orderStage(selectedOrder));
    const nextStage = fulfilmentStages[currentIndex + 1];
    if (!nextStage) return;
    await runMutation(
      () => demoApi.updateOrderStage(selectedOrder.id, { tenantId: tenant.id, stage: nextStage }),
      `${selectedOrder.id} moved to ${nextStage.toLowerCase()}`
    );
    setSelectedOrder((current) => ({ ...current, fulfilmentStage: nextStage, dispatch: nextStage, delivery: nextStage === "Delivered" ? "Delivered" : nextStage === "Dispatched" ? "In transit" : "Pending" }));
  }

  const currentStage = selectedOrder ? orderStage(selectedOrder) : null;
  const nextStage = selectedOrder ? fulfilmentStages[fulfilmentStages.indexOf(currentStage) + 1] : null;

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Suppliers" value={tenant.suppliers.length} detail="Procurement sources" />
        <MetricCard label="Purchases" value={tenant.purchases.length} detail="Incoming lots" />
        <MetricCard label="Sales orders" value={tenant.orders.length} detail="Customer demand" />
        <MetricCard label="Reserved stock" value={number(tenant.products.reduce((sum, item) => sum + Number(item.reserved || 0), 0))} detail="Committed to sales" />
      </section>

      <section className="split-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>Stock position</h2>
            <span className="muted">Available by product</span>
          </div>
          <div className="price-list">
            {tenant.products.map((product) => (
              <article className="stock-row" key={product.id}>
                <strong>{product.name}</strong>
                <span>{number(Number(product.stock || 0) - Number(product.reserved || 0))} available</span>
                <StatusPill value={Number(product.stock || 0) - Number(product.reserved || 0) < Number(product.lowAt || 0) ? "Low" : "Healthy"} />
              </article>
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>Fulfilment workflow</h2>
            <span className="muted">Controlled order transitions</span>
          </div>
          <div className="flow-row order-flow">
            {fulfilmentStages.map((step) => <span key={step}>{step}</span>)}
          </div>
        </div>
      </section>

      <div className="toolbar records-toolbar">
        <div className="record-filters">
          <input className="search-input" aria-label="Search orders" placeholder="Search orders or customers" value={query} onChange={(event) => setQuery(event.target.value)} />
          <label className="filter-control compact-filter">Order status
            <select value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)}>
              <option>All orders</option><option>Open</option><option>Delayed</option>{fulfilmentStages.map((stage) => <option key={stage}>{stage}</option>)}
            </select>
          </label>
        </div>
        <span className="muted">{orders.length} of {tenant.orders.length} orders</span>
      </div>

      <DataTable
        caption="Sales order fulfilment queue"
        columns={[
          { key: "id", label: "Order" },
          { key: "customer", label: "Customer" },
          { key: "product", label: "Product" },
          { key: "total", label: "Total", render: (row) => currency(row.total) },
          { key: "stage", label: "Stage", render: (row) => <StatusPill value={orderStage(row)} /> },
          { key: "payment", label: "Payment", render: (row) => <StatusPill value={row.payment} /> },
          { key: "actions", label: "", render: (row) => <Button size="sm" icon={Eye} onClick={() => setSelectedOrder(row)}>Review</Button> }
        ]}
        rows={orders}
        empty="No orders match these filters."
      />

      <Dialog
        open={Boolean(selectedOrder)}
        title={selectedOrder?.id || "Sales order"}
        description={selectedOrder ? `${selectedOrder.customer} · ${selectedOrder.product}` : "Fulfilment details"}
        onClose={() => setSelectedOrder(null)}
        actions={<><Button onClick={() => setSelectedOrder(null)}>Close</Button>{nextStage && <Button variant="primary" icon={ArrowRight} onClick={advanceOrder}>Move to {nextStage}</Button>}</>}
      >
        {selectedOrder && (
          <div className="detail-stack">
            <div className="detail-summary">
              <span><small>Order value</small><strong>{currency(selectedOrder.total)}</strong></span>
              <span><small>Quantity</small><strong>{number(selectedOrder.quantity)}</strong></span>
              <span><small>Payment</small><strong>{selectedOrder.payment}</strong></span>
              <span><small>Current owner</small><strong>{selectedOrder.owner || "Operations team"}</strong></span>
            </div>
            <section>
              <div className="detail-heading"><Truck size={17} aria-hidden="true" /><h3>Fulfilment progress</h3></div>
              <ol className="fulfilment-progress">
                {fulfilmentStages.map((stage, index) => {
                  const currentIndex = fulfilmentStages.indexOf(currentStage);
                  const state = index < currentIndex ? "complete" : index === currentIndex ? "current" : "upcoming";
                  return <li className={state} key={stage}>{state === "complete" ? <PackageCheck size={16} /> : <ClipboardCheck size={16} />}<span>{stage}</span></li>;
                })}
              </ol>
            </section>
            {selectedOrder.dispatch === "Delayed" && <div className="ds-alert ds-alert-warning"><Truck size={18} /><div><strong>Dispatch exception</strong><p>This order is delayed. Confirm stock and transport before advancing it.</p></div></div>}
          </div>
        )}
      </Dialog>
    </>
  );
}
