export function EmptyState({ title = "No records yet", description = "Create the first record to start filling this workspace." }) {
  return (
    <div className="ds-empty-state" role="status">
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}
