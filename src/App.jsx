import { useEffect, useMemo, useReducer, useState } from "react";
import { BarChart3, Bell, Boxes, ClipboardList, CreditCard, LayoutDashboard, Menu, Package, ReceiptText, ShieldCheck, Users, X } from "lucide-react";
import { demoApi } from "./services/demoApi.js";
import { appReducer, initialAppState, selectSessionUser, selectTenant } from "./state/appState.js";
import { DashboardView } from "./views/DashboardView.jsx";
import { CustomersView } from "./views/CustomersView.jsx";
import { ProductsView } from "./views/ProductsView.jsx";
import { OperationsView } from "./views/OperationsView.jsx";
import { PaymentsView } from "./views/PaymentsView.jsx";
import { NotificationsView } from "./views/NotificationsView.jsx";
import { TeamView } from "./views/TeamView.jsx";
import { AuditView } from "./views/AuditView.jsx";
import { AdminView } from "./views/AdminView.jsx";
import { FastApiWorkspaceView } from "./views/FastApiWorkspaceView.jsx";
import { ErrorBoundary } from "./design-system/ErrorBoundary.jsx";
import { Alert } from "./design-system/Feedback.jsx";
import { ToastProvider, useToast } from "./design-system/Toast.jsx";

const navigation = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "customers", label: "Customers", icon: Users },
  { key: "products", label: "Products", icon: Package },
  { key: "operations", label: "Operations", icon: Boxes },
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "billing", label: "Billing", icon: ReceiptText, apiOnly: true },
  { key: "team", label: "Team", icon: ShieldCheck },
  { key: "audit", label: "Audit log", icon: ClipboardList },
  { key: "admin", label: "Super admin", icon: BarChart3, adminOnly: true, demoOnly: true }
];

const titles = {
  dashboard: "Dashboard",
  customers: "Customers",
  products: "Products",
  operations: "Operations",
  payments: "Payments",
  notifications: "Notifications",
  billing: "Billing & plan",
  team: "Team & roles",
  audit: "Audit log",
  admin: "Super admin"
};

function initialWorkspaceMode() {
  const configuredMode = import.meta.env.VITE_WORKSPACE_MODE;
  const productionDefault = configuredMode || (import.meta.env.PROD ? "fastapi" : "demo");
  const developerMode = new URLSearchParams(window.location.search).get("developer") === "1";
  return developerMode ? localStorage.getItem("tradeos_workspace_mode") || productionDefault : productionDefault;
}

export function App() {
  return (
    <ToastProvider>
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </ToastProvider>
  );
}

function AppContent() {
  const [state, dispatch] = useReducer(appReducer, initialAppState);
  const [activeView, setActiveView] = useState("dashboard");
  const [navigationContext, setNavigationContext] = useState(null);
  const [workspaceMode, setWorkspaceMode] = useState(initialWorkspaceMode);
  const [apiSession, setApiSession] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [compactNavigation, setCompactNavigation] = useState(() => window.matchMedia("(max-width: 900px)").matches);
  const [status, setStatus] = useState("Loading workspace...");
  const [demoError, setDemoError] = useState("");
  const developerToolsEnabled = useMemo(() => new URLSearchParams(window.location.search).get("developer") === "1", []);

  const user = useMemo(() => selectSessionUser(state), [state]);
  const tenant = useMemo(() => selectTenant(state), [state]);
  const shellUser = workspaceMode === "fastapi" && apiSession
    ? { ...apiSession.user, role: apiSession.tenantContext.role, isSuperAdmin: Boolean(apiSession.user.is_platform_admin) }
    : user;
  const shellTenant = workspaceMode === "fastapi" && apiSession
    ? {
        name: apiSession.tenantContext.tenant.business_name,
        location: apiSession.tenantContext.tenant.location,
        industry: apiSession.tenantContext.tenant.industry
      }
    : tenant;
  const { notify } = useToast();

  useEffect(() => {
    if (workspaceMode !== "demo") return;
    let cancelled = false;
    demoApi.bootstrap().then((payload) => {
      if (cancelled) return;
      dispatch({ type: "hydrate", payload });
      setStatus("Workspace ready");
      setDemoError("");
    }).catch((error) => {
      const message = error.message || "Demo workspace could not load";
      setStatus(message);
      setDemoError(message);
      notify(message, "error");
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceMode]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setMobileNavOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    function syncNavigation(event) {
      setCompactNavigation(event.matches);
      if (!event.matches) setMobileNavOpen(false);
    }
    media.addEventListener("change", syncNavigation);
    return () => media.removeEventListener("change", syncNavigation);
  }, []);

  useEffect(() => {
    if (!compactNavigation || !mobileNavOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [compactNavigation, mobileNavOpen]);

  function switchWorkspaceMode(mode) {
    localStorage.setItem("tradeos_workspace_mode", mode);
    setWorkspaceMode(mode);
    setActiveView("dashboard");
    setNavigationContext(null);
    setDemoError("");
  }

  async function runMutation(action, successMessage) {
    setStatus("Saving...");
    setDemoError("");
    try {
      const payload = await action();
      dispatch({ type: "hydrate", payload });
      setStatus(successMessage);
      notify(successMessage, "success");
    } catch (error) {
      const message = error.message || "Action failed";
      setStatus(message);
      setDemoError(message);
      notify(message, "error");
    }
  }

  async function switchUser(userId) {
    await runMutation(() => demoApi.login(userId), "Signed in");
    setActiveView("dashboard");
    setNavigationContext(null);
  }

  async function switchTenant(tenantId) {
    setStatus("Switching tenant...");
    const payload = await demoApi.bootstrap(tenantId);
    dispatch({ type: "hydrate", payload });
    setStatus("Tenant switched");
  }

  async function publishPage() {
    await runMutation(() => demoApi.publishPage(state.activeTenantId), "Public page published");
  }

  function navigateTo(view, context = null) {
    setActiveView(view);
    setNavigationContext(context);
    setMobileNavOpen(false);
  }

  const visibleNavigation = navigation.filter((item) => (
    (!item.adminOnly || shellUser?.isSuperAdmin)
    && (!item.apiOnly || workspaceMode === "fastapi")
    && (!item.demoOnly || workspaceMode === "demo")
  ));
  const viewProps = { state, tenant, user, runMutation, onNavigate: navigateTo, navigationContext };

  return (
    <div className="app-shell">
      <button
        className={`sidebar-backdrop ${mobileNavOpen ? "open" : ""}`}
        type="button"
        aria-label="Close navigation"
        tabIndex={mobileNavOpen ? 0 : -1}
        onClick={() => setMobileNavOpen(false)}
      />
      <aside
        className={`sidebar ${mobileNavOpen ? "open" : ""}`}
        id="primary-sidebar"
        aria-label="Primary navigation"
        aria-hidden={compactNavigation && !mobileNavOpen ? true : undefined}
        inert={compactNavigation && !mobileNavOpen}
      >
        <div className="brand-block">
          <div className="logo-mark">TO</div>
          <div>
            <strong>TradeOS</strong>
            <span>Business workspace</span>
          </div>
          <button className="sidebar-close" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="nav-list">
          {visibleNavigation.map(({ key, label, icon: Icon }) => (
            <button className={`nav-item nav-item-flex ${activeView === key ? "active" : ""}`} key={key} onClick={() => navigateTo(key)}>
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="tenant-card">
          <span>Workspace</span>
          <div className="workspace-identity">
            <strong>{shellTenant?.name || "TradeOS workspace"}</strong>
            <small>{shellTenant?.location || "Secure business operations"}</small>
          </div>
          <div className="signed-in-user">
            <span>Signed in as</span>
            <strong>{shellUser?.name || "Workspace user"}</strong>
            <small>{shellUser?.role || "Team member"}</small>
          </div>
          {user?.isSuperAdmin && workspaceMode === "demo" && (
            <select value={state.activeTenantId} onChange={(event) => switchTenant(event.target.value)} aria-label="Choose tenant">
              {state.tenants.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          )}
          {developerToolsEnabled && (
            <details className="developer-tools">
              <summary>Developer tools</summary>
              <span>Data source</span>
              <div className="segmented-control" role="group" aria-label="Workspace mode">
                <button className={workspaceMode === "demo" ? "active" : ""} onClick={() => switchWorkspaceMode("demo")} type="button">Demo</button>
                <button className={workspaceMode === "fastapi" ? "active" : ""} onClick={() => switchWorkspaceMode("fastapi")} type="button">API</button>
              </div>
              {workspaceMode === "demo" && (
                <select value={state.sessionUserId} onChange={(event) => switchUser(event.target.value)} aria-label="Choose demo account">
                {state.users.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} - {item.role}</option>
                ))}
              </select>
              )}
            </details>
          )}
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              className="mobile-nav-button"
              type="button"
              aria-label="Open navigation"
              aria-controls="primary-sidebar"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <div>
              <p className="eyebrow">{shellTenant?.industry || "Business operations"}</p>
              <h1>{workspaceMode === "fastapi" && !apiSession ? "Secure sign in" : titles[activeView]}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="muted">{workspaceMode === "fastapi" ? apiSession ? "Connected to production API" : "Protected workspace access" : status === "Workspace ready" ? "All changes saved" : status}</span>
            {workspaceMode === "demo" && <button className="primary-button" onClick={publishPage}>Share catalog</button>}
          </div>
        </header>

        <section className="view-host" aria-live="polite">
          {workspaceMode === "fastapi" && (
            <FastApiWorkspaceView
              activeView={activeView}
              developerToolsEnabled={developerToolsEnabled}
              onSessionChange={setApiSession}
            />
          )}
          {workspaceMode === "demo" && demoError && (
            <Alert tone="error" title="Demo workspace unavailable">
              {demoError}
            </Alert>
          )}
          {workspaceMode === "demo" && activeView === "dashboard" && <DashboardView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "customers" && <CustomersView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "products" && <ProductsView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "operations" && <OperationsView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "payments" && <PaymentsView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "notifications" && <NotificationsView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "team" && <TeamView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "audit" && <AuditView {...viewProps} />}
          {workspaceMode === "demo" && activeView === "admin" && <AdminView {...viewProps} />}
        </section>
      </main>
    </div>
  );
}
