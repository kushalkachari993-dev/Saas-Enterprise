export function Button({ children, variant = "secondary", size = "md", icon: Icon, className = "", ...props }) {
  const classes = ["ds-button", `ds-button-${variant}`, `ds-button-${size}`, className].filter(Boolean).join(" ");
  return (
    <button className={classes} type="button" {...props}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}

export function IconButton({ label, icon: Icon, variant = "ghost", className = "", ...props }) {
  return (
    <button className={["ds-icon-button", `ds-button-${variant}`, className].filter(Boolean).join(" ")} aria-label={label} title={label} type="button" {...props}>
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}
