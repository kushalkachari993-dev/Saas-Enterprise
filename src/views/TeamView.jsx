import { useState } from "react";
import { DataTable } from "../components/DataTable.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { demoApi } from "../services/demoApi.js";

export function TeamView({ tenant, runMutation }) {
  const [form, setForm] = useState({ name: "", contact: "", role: "Staff" });

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    await runMutation(() => demoApi.inviteTeamMember({ tenantId: tenant.id, ...form }), "Team invitation created");
    setForm({ name: "", contact: "", role: "Staff" });
  }

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <h2>Invite employee</h2>
          <span className="muted">Role-aware tenant access</span>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label>Name<input value={form.name} onChange={(event) => update("name", event.target.value)} required /></label>
          <label>Contact<input value={form.contact} onChange={(event) => update("contact", event.target.value)} /></label>
          <label>Role<select value={form.role} onChange={(event) => update("role", event.target.value)}><option>Staff</option><option>Manager</option><option>Sales Executive</option><option>Warehouse Operator</option></select></label>
          <div className="toolbar full-span">
            <span className="muted">Invited users inherit tenant scoping.</span>
            <button className="primary-button" type="submit">Invite</button>
          </div>
        </form>
      </section>

      <DataTable
        columns={[
          { key: "name", label: "Name", render: (row) => <strong>{row.name}</strong> },
          { key: "role", label: "Role" },
          { key: "contact", label: "Contact" },
          { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
          { key: "tenant", label: "Tenant", render: () => tenant.name }
        ]}
        rows={tenant.team}
      />
    </>
  );
}
