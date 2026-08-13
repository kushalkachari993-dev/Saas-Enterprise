import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { currency, number } from "../lib/format.js";
import { AlertTriangle, ArrowRight, BellRing, PackageSearch, Truck } from "lucide-react";

function aiSummary(tenant) {
  const sales = tenant.orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const lowStock = tenant.products.filter((product) => Number(product.stock || 0) - Number(product.reserved || 0) < Number(product.lowAt || 0));
  const pendingPayments = tenant.payments.filter((payment) => payment.status !== "Paid").length;
  const leadProduct = tenant.products[0]?.name || "Lead commodity";
  return `${tenant.name} has ${currency(sales)} in open sales activity. ${leadProduct} is the current lead product. ${lowStock.length} stock item(s) need attention and ${pendingPayments} payment row(s) need follow-up.`;
}

export function DashboardView({ tenant, onNavigate }) {
  if (!tenant) return null;
  const sales = tenant.orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const inventory = tenant.products.reduce((sum, product) => sum + Number(product.stock || 0), 0);
  const pendingOrders = tenant.orders.filter((order) => order.delivery !== "Delivered");
  const pendingPayments = tenant.payments.filter((payment) => payment.status !== "Paid");
  const overduePayments = pendingPayments.filter((payment) => payment.status === "Overdue");
  const lowStock = tenant.products.filter((product) => Number(product.stock || 0) - Number(product.reserved || 0) < Number(product.lowAt || 0));
  const deliveryFailures = tenant.notifications.filter((notification) => Number(notification.failed || 0) > 0 || notification.status === "Retry needed");
  const priorities = [
    overduePayments.length && {
      key: "payments",
      context: { paymentStatus: "Overdue" },
      icon: AlertTriangle,
      tone: "critical",
      count: overduePayments.length,
      title: "Collect overdue payments",
      detail: `${currency(overduePayments.reduce((sum, payment) => sum + Number(payment.due || 0) - Number(payment.paid || 0), 0))} needs follow-up`,
      action: "Review ledger"
    },
    pendingOrders.length && {
      key: "operations",
      context: { orderStatus: "Open" },
      icon: Truck,
      tone: "attention",
      count: pendingOrders.length,
      title: "Move orders to delivery",
      detail: `${pendingOrders.filter((order) => order.dispatch === "Delayed").length} delayed, ${pendingOrders.length} still open`,
      action: "Open orders"
    },
    lowStock.length && {
      key: "products",
      context: { stockStatus: "Low stock" },
      icon: PackageSearch,
      tone: "attention",
      count: lowStock.length,
      title: "Replenish low stock",
      detail: lowStock.map((product) => product.name).join(", "),
      action: "Review stock"
    },
    deliveryFailures.length && {
      key: "notifications",
      context: { deliveryStatus: "Needs attention" },
      icon: BellRing,
      tone: "neutral",
      count: deliveryFailures.reduce((sum, notification) => sum + Number(notification.failed || 0), 0),
      title: "Resolve message failures",
      detail: `${deliveryFailures.length} campaigns need attention`,
      action: "View delivery"
    }
  ].filter(Boolean);

  return (
    <>
      <section className="panel priority-panel">
        <div className="panel-head">
          <div>
            <p className="section-kicker">Today</p>
            <h2>Your priorities</h2>
          </div>
          <span className="muted">{priorities.length} areas need attention</span>
        </div>
        <div className="priority-grid">
          {priorities.map(({ key, context, icon: Icon, tone, count, title, detail, action }) => (
            <button className={`priority-card ${tone}`} type="button" key={key} onClick={() => onNavigate?.(key, context)}>
              <span className="priority-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="priority-copy">
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              <span className="priority-action"><b>{count}</b>{action}<ArrowRight size={16} aria-hidden="true" /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="metrics-grid">
        <MetricCard label="Open sales" value={currency(sales)} detail={`${tenant.orders.length} customer orders`} />
        <MetricCard label="Inventory" value={number(inventory)} detail="Units in stock" />
        <MetricCard label="Pending orders" value={pendingOrders.length} detail="Dispatch workflow" />
        <MetricCard label="Payments due" value={pendingPayments.length} detail="Reminders ready" />
      </section>

      <section className="split-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>Business brief</h2>
            <StatusPill value="Updated" />
          </div>
          <p className="summary-text">{aiSummary(tenant)}</p>
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>Daily price board</h2>
            <span className="muted">Compared with previous price</span>
          </div>
          <div className="price-list">
            {tenant.prices.slice(0, 5).map((price) => {
              const product = tenant.products.find((item) => item.id === price.productId);
              const trend = Number(price.price) >= Number(price.previous) ? "trend-up" : "trend-down";
              return (
                <article className="price-row" key={`${price.productId}-${price.date}`}>
                  <strong>{product?.name || "Product"}</strong>
                  <span>{currency(price.price)}</span>
                  <span className={trend}>{Number(price.price) >= Number(price.previous) ? "Up" : "Down"}</span>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Operational flow</h2>
          <span className="muted">Supplier to customer</span>
        </div>
        <div className="flow-row">
          {["Supplier", "Collection", "Quality check", "Warehouse", "Order", "Dispatch", "Delivery"].map((step) => <span key={step}>{step}</span>)}
        </div>
      </section>
    </>
  );
}
