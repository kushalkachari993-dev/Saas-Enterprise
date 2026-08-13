import { useMemo, useState } from "react";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { demoApi } from "../services/demoApi.js";
import { currency, number } from "../lib/format.js";

export function ProductsView({ tenant, runMutation, navigationContext }) {
  const [form, setForm] = useState({ name: "", unit: "kg", defaultPrice: "" });
  const [stockFilter, setStockFilter] = useState(navigationContext?.stockStatus || "All stock");
  const visibleProducts = useMemo(() => tenant.products.filter((product) => {
    if (stockFilter === "All stock") return true;
    const available = Number(product.stock || 0) - Number(product.reserved || 0);
    return stockFilter === "Low stock" ? available < Number(product.lowAt || 0) : available >= Number(product.lowAt || 0);
  }), [tenant.products, stockFilter]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    await runMutation(() => demoApi.createProduct({ tenantId: tenant.id, ...form, defaultPrice: Number(form.defaultPrice || 0) }), "Product added");
    setForm({ name: "", unit: "kg", defaultPrice: "" });
  }

  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Products" value={tenant.products.length} detail="Commodity catalogue" />
        <MetricCard label="Available stock" value={number(tenant.products.reduce((sum, item) => sum + Number(item.stock || 0) - Number(item.reserved || 0), 0))} detail="After reservations" />
        <MetricCard label="Low stock" value={tenant.products.filter((item) => Number(item.stock || 0) - Number(item.reserved || 0) < Number(item.lowAt || 0)).length} detail="Needs purchase planning" />
        <MetricCard label="Price entries" value={tenant.prices.length} detail="Daily board history" />
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Add product</h2>
          <span className="muted">Created under {tenant.slug}</span>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>Name<input value={form.name} onChange={(event) => update("name", event.target.value)} required /></label>
          <label>Unit<select value={form.unit} onChange={(event) => update("unit", event.target.value)}><option>kg</option><option>ton</option><option>bag</option></select></label>
          <label>Default price<input type="number" value={form.defaultPrice} onChange={(event) => update("defaultPrice", event.target.value)} /></label>
          <div className="toolbar full-span">
            <span className="muted">Inventory and price workflows can reuse this product.</span>
            <button className="primary-button" type="submit">Add product</button>
          </div>
        </form>
      </section>

      <div className="toolbar records-toolbar">
        <label className="filter-control compact-filter">Stock status
          <select value={stockFilter} onChange={(event) => setStockFilter(event.target.value)}>
            <option>All stock</option><option>Low stock</option><option>Healthy</option>
          </select>
        </label>
        <span className="muted">Showing {visibleProducts.length} of {tenant.products.length} products</span>
      </div>

      <section className="record-grid">
        {visibleProducts.map((product) => (
          <article className="record-card" key={product.id}>
            <div className="panel-head">
              <strong>{product.name}</strong>
              <StatusPill value={product.status || "Active"} />
            </div>
            <span className="muted">{currency(product.defaultPrice)} per {product.unit}</span>
            <span>Stock {number(product.stock)} | Reserved {number(product.reserved)} | Low at {number(product.lowAt)}</span>
          </article>
        ))}
      </section>
    </>
  );
}
