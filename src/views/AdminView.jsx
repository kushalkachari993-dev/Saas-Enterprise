import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";

export function AdminView({ state }) {
  const tenants = state.tenants;
  return (
    <>
      <section className="metrics-grid">
        <MetricCard label="Tenants" value={tenants.length} detail="Platform accounts" />
        <MetricCard label="Active" value={tenants.filter((item) => item.status === "Active").length} detail="Live workspaces" />
        <MetricCard label="Trials" value={tenants.filter((item) => item.status === "Trial").length} detail="Evaluation accounts" />
        <MetricCard label="AI usage" value={tenants.reduce((sum, item) => sum + Number(item.usage?.ai || 0), 0)} detail="Across tenants" />
      </section>
      <DataTable
        columns={[
          { key: "name", label: "Tenant", render: (row) => <strong>{row.name}</strong> },
          { key: "owner", label: "Owner" },
          { key: "plan", label: "Plan" },
          { key: "staff", label: "Staff", render: (row) => row.usage?.staff || 0 },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> }
        ]}
        rows={tenants}
      />
    </>
  );
}
