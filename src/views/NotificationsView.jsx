import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, MessageCircle } from "lucide-react";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { demoApi } from "../services/demoApi.js";
import { currency, customerGroupName } from "../lib/format.js";

function priceMessage(tenant) {
  const price = tenant.prices[0];
  const product = tenant.products.find((item) => item.id === price?.productId);
  if (!price || !product) return `Hello, ${tenant.name} has a new trade update.`;
  return `Today ${product.name} price is Rs ${price.price} per ${product.unit} at ${tenant.name}. Contact ${tenant.whatsapp} on WhatsApp to place your order.`;
}

function reminderDraft(tenant, payment) {
  if (!payment) return priceMessage(tenant);
  const balance = Number(payment.due || 0) - Number(payment.paid || 0);
  const relatedOrder = tenant.orders.find((order) => order.customer === payment.party && order.payment !== "Paid");
  const reference = relatedOrder ? ` for order ${relatedOrder.id}` : "";
  const dueDate = payment.dueDate ? ` The payment was due on ${payment.dueDate}.` : "";
  return `Hello ${payment.party}, this is a friendly reminder that ${currency(balance)} remains outstanding${reference}.${dueDate} Please share payment confirmation or contact ${tenant.name} if you need assistance.`;
}

export function NotificationsView({ tenant, runMutation, navigationContext }) {
  const reminderPayment = navigationContext?.reminderPayment || null;
  const reminderCustomer = reminderPayment ? tenant.customers.find((customer) => customer.name === reminderPayment.party) : null;
  const groups = useMemo(() => Array.from(new Set(tenant.customers.map(customerGroupName))), [tenant.customers]);
  const [audience, setAudience] = useState(reminderCustomer ? "selected_customer" : "all_customers");
  const [group, setGroup] = useState(groups[0] || "general");
  const [customerId, setCustomerId] = useState(reminderCustomer?.id || tenant.customers[0]?.id || "");
  const [channel, setChannel] = useState(["WhatsApp", "SMS", "Email"].includes(reminderCustomer?.preference) ? reminderCustomer.preference : "WhatsApp");
  const [message, setMessage] = useState(() => reminderDraft(tenant, reminderPayment));
  const [historyFilter, setHistoryFilter] = useState(navigationContext?.deliveryStatus || "All delivery");
  const notifications = useMemo(() => tenant.notifications.filter((item) => {
    if (historyFilter === "All delivery") return true;
    if (historyFilter === "Needs attention") return Number(item.failed || 0) > 0 || item.status === "Retry needed";
    return item.status === historyFilter;
  }), [tenant.notifications, historyFilter]);
  const selectedCustomer = tenant.customers.find((customer) => customer.id === customerId);

  async function send() {
    await runMutation(() => demoApi.sendNotification({
      tenantId: tenant.id,
      channel,
      audience: audience === "selected_customer" ? selectedCustomer?.name : audience,
      customerIds: audience === "selected_customer" && customerId ? [customerId] : [],
      customerGroup: audience === "customer_group" ? group : null,
      message,
      context: reminderPayment ? { type: "payment_reminder", party: reminderPayment.party } : { type: "price_update" }
    }), `${channel} message queued`);
  }

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Notifications" value={tenant.notifications.length} detail="History" />
        <MetricCard label="Recipients" value={tenant.customers.length} detail="Reachable customers" />
        <MetricCard label="Groups" value={groups.length} detail="Segment targeting" />
        <MetricCard label="Delivery issues" value={tenant.notifications.reduce((sum, item) => sum + Number(item.failed || 0), 0)} detail="Needs review" />
      </section>

      <section className="split-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <p className="section-kicker">Review before sending</p>
              <h2>{reminderPayment ? "Payment reminder" : "Message composer"}</h2>
            </div>
            <MessageCircle size={19} aria-hidden="true" />
          </div>
          {reminderPayment && <div className="composer-context"><CheckCircle2 size={17} /><span><strong>{reminderPayment.party}</strong><small>{currency(Number(reminderPayment.due || 0) - Number(reminderPayment.paid || 0))} outstanding · {reminderCustomer?.preference || "Preferred channel not set"}</small></span></div>}
          <div className="form-grid">
            <label>Audience<select value={audience} onChange={(event) => setAudience(event.target.value)}><option value="all_customers">All customers</option><option value="customer_group">Customer group</option><option value="selected_customer">Individual customer</option></select></label>
            {audience === "customer_group" && <label>Group<select value={group} onChange={(event) => setGroup(event.target.value)}>{groups.map((item) => <option key={item}>{item}</option>)}</select></label>}
            {audience === "selected_customer" && <label>Customer<select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>{tenant.customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.name}</option>)}</select></label>}
            <label>Channel<select value={channel} onChange={(event) => setChannel(event.target.value)}><option>WhatsApp</option><option>SMS</option><option>Email</option></select></label>
            <label className="full-span">Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} /></label>
            <div className="toolbar full-span">
              <span className="muted">Messages remain queued until an enabled provider delivers them.</span>
              <div className="topbar-actions">
                <button className="secondary-button" type="button" onClick={() => setMessage(reminderDraft(tenant, reminderPayment))}>Regenerate draft</button>
                <button className="primary-button" type="button" onClick={send} disabled={!message.trim() || (audience === "selected_customer" && !customerId)}>Queue {channel}</button>
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Delivery activity</h2>
              <span className="muted">Latest first</span>
            </div>
            <label className="filter-control compact-filter">Status
              <select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)}><option>All delivery</option><option>Needs attention</option><option>Queued</option><option>Delivered</option><option>Retry needed</option></select>
            </label>
          </div>
          <div className="record-grid">
            {notifications.map((item, index) => (
              <article className="record-card delivery-card" key={`${item.channel}-${item.audience}-${index}`}>
                <div className="panel-head"><strong>{item.channel} to {item.audience}</strong><StatusPill value={item.status} /></div>
                <span className="muted">{item.sent || 0} sent · {item.failed || 0} failed</span>
                {Number(item.failed || 0) > 0 && <span className="delivery-warning"><AlertTriangle size={14} />Review failed recipients before retrying.</span>}
              </article>
            ))}
            {!notifications.length && <p className="muted">No delivery activity matches this filter.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
