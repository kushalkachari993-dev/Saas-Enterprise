import { EmptyState } from "../design-system/EmptyState.jsx";

export function DataTable({ columns, rows, empty = "No records yet.", caption, busy = false }) {
  return (
    <div className="table-panel" aria-busy={busy || undefined}>
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => <th key={column.key}>{column.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={row.id || index}>
              {columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}
            </tr>
          )) : (
            <tr>
              <td colSpan={columns.length}><EmptyState title={empty} description="Rows will appear here after data is available." /></td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
