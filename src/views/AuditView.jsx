import { DataTable } from "../components/DataTable.jsx";

export function AuditView({ state, tenant, user }) {
  const logs = user?.isSuperAdmin ? state.auditLogs : state.auditLogs.filter((item) => item.tenantId === tenant.id);

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <h2>{user?.isSuperAdmin ? "All tenant activity" : tenant.name}</h2>
          <span className="muted">Immutable activity stream</span>
        </div>
        <DataTable
          columns={[
            { key: "time", label: "Time" },
            { key: "actor", label: "Actor", render: (row) => <strong>{row.actor}</strong> },
            { key: "action", label: "Action" },
            { key: "entity", label: "Entity" }
          ]}
          rows={logs}
        />
      </section>
    </>
  );
}
