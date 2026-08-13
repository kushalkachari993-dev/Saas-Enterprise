import { AlertTriangle, Loader2, RefreshCcw, ShieldAlert, WifiOff } from "lucide-react";
import { Button } from "./Button.jsx";

const alertIcons = {
  error: AlertTriangle,
  warning: ShieldAlert,
  info: WifiOff
};

export function Alert({ tone = "info", title, children, action }) {
  const Icon = alertIcons[tone] || WifiOff;
  return (
    <div className={`ds-alert ds-alert-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon size={18} aria-hidden="true" />
      <div>
        {title && <strong>{title}</strong>}
        {children && <p>{children}</p>}
      </div>
      {action && <div className="ds-alert-action">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ title = "Loading", description = "Fetching the latest workspace data." }) {
  return (
    <div className="ds-loading-block" role="status" aria-live="polite">
      <Loader2 size={20} aria-hidden="true" className="ds-spin" />
      <div>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
    </div>
  );
}

export function PartialFailureList({ errors, onRetry }) {
  if (!errors?.length) return null;
  return (
    <Alert
      tone="warning"
      title={`${errors.length} backend ${errors.length === 1 ? "module" : "modules"} did not load`}
      action={onRetry ? <Button size="sm" icon={RefreshCcw} onClick={onRetry}>Retry</Button> : null}
    >
      {errors.slice(0, 4).map((error) => `${error.label}: ${error.message}`).join(" | ")}
      {errors.length > 4 ? ` | ${errors.length - 4} more` : ""}
    </Alert>
  );
}
