import { X } from "lucide-react";
import { IconButton, Button } from "./Button.jsx";

export function Dialog({ open, title, description, children, onClose, actions }) {
  if (!open) return null;
  return (
    <div className="ds-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}>
      <section className="ds-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby={description ? "dialog-description" : undefined}>
        <div className="ds-dialog-head">
          <div>
            <h2 id="dialog-title">{title}</h2>
            {description && <p className="muted" id="dialog-description">{description}</p>}
          </div>
          <IconButton label="Close dialog" icon={X} onClick={onClose} />
        </div>
        <div className="ds-dialog-body">{children}</div>
        {actions && <div className="ds-dialog-actions">{actions}</div>}
      </section>
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel", onConfirm, onCancel, children }) {
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={onCancel}
      actions={(
        <>
          <Button variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
          <Button variant="primary" onClick={onConfirm}>{confirmLabel}</Button>
        </>
      )}
    >
      {children}
    </Dialog>
  );
}
