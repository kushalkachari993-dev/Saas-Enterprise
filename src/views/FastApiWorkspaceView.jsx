import { useEffect, useMemo, useState } from "react";
import { Activity, KeyRound, LogOut, RefreshCcw, Server, UserPlus } from "lucide-react";
import { DataTable } from "../components/DataTable.jsx";
import { MetricCard } from "../components/MetricCard.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { Alert, LoadingBlock } from "../design-system/Feedback.jsx";
import { useToast } from "../design-system/Toast.jsx";
import { fastApi, getSavedApiBase, saveApiBase } from "../services/fastApi.js";
import { FastApiDataView } from "./FastApiDataView.jsx";

const initialLogin = {
  email: "owner@keralarubber.example",
  password: "password123",
  mfa_code: ""
};

const initialRegister = {
  owner_name: "",
  business_name: "",
  email: "",
  password: "",
  phone: "",
  location: "",
  industry: "natural_rubber"
};

export function FastApiWorkspaceView({ activeView = "dashboard", developerToolsEnabled = false, onSessionChange }) {
  const [apiBase, setApiBase] = useState(getSavedApiBase);
  const [status, setStatus] = useState("Checking FastAPI session...");
  const [session, setSession] = useState(null);
  const [readiness, setReadiness] = useState(null);
  const [phase, setPhase] = useState("loading");
  const [error, setError] = useState("");
  const [loginForm, setLoginForm] = useState(initialLogin);
  const [registerForm, setRegisterForm] = useState(initialRegister);
  const [mfaRequired, setMfaRequired] = useState(false);
  const { notify } = useToast();
  const isBusy = phase === "loading" || phase === "saving";

  const usageRows = useMemo(() => {
    if (!session?.tenantUsage?.usage) return [];
    return Object.entries(session.tenantUsage.usage).map(([key, value]) => ({
      id: key,
      resource: key.replaceAll("_", " "),
      used: value.used,
      limit: value.limit ?? "Unlimited",
      remaining: value.remaining ?? "Unlimited"
    }));
  }, [session]);

  useEffect(() => {
    loadSession();
  }, []);

  async function run(action, successMessage, busyMessage = "Contacting FastAPI...", busyPhase = "loading") {
    setPhase(busyPhase);
    setError("");
    setStatus(busyMessage);
    try {
      await action();
      setStatus(successMessage);
      setPhase("idle");
    } catch (error) {
      const wasSignedIn = Boolean(session);
      const message = error.sessionExpired
        ? wasSignedIn
          ? "Your FastAPI session expired. Sign in again."
          : "Sign in or seed the demo workspace to load tenant data."
        : error.message;
      if (error.sessionExpired) {
        setSession(null);
        onSessionChange?.(null);
        setMfaRequired(false);
      }
      setError(message);
      setStatus(error.sessionExpired ? "Sign in required" : "FastAPI request failed");
      setPhase("idle");
      if (!error.sessionExpired || wasSignedIn) notify(message, "error");
    }
  }

  async function loadSession() {
    await run(async () => {
      const [readinessPayload, sessionPayload] = await Promise.allSettled([
        fastApi.loadReadiness(apiBase),
        fastApi.loadSession(apiBase)
      ]);
      if (readinessPayload.status === "fulfilled") setReadiness(readinessPayload.value);
      if (sessionPayload.status === "rejected") throw sessionPayload.reason;
      setSession(sessionPayload.value);
      onSessionChange?.(sessionPayload.value);
    }, "Authenticated FastAPI session loaded", "Checking FastAPI session...");
  }

  async function loadReadiness() {
    saveApiBase(apiBase);
    await run(async () => {
      setReadiness(await fastApi.loadReadiness(apiBase));
    }, "FastAPI readiness checked", "Checking operational readiness...");
  }

  async function login(event) {
    event.preventDefault();
    saveApiBase(apiBase);
    await run(async () => {
      const payload = await fastApi.login(apiBase, {
        email: loginForm.email,
        password: loginForm.password,
        mfa_code: loginForm.mfa_code || null
      });
      if (payload.mfa_required) {
        setMfaRequired(true);
        setStatus("MFA code required");
        return;
      }
      setMfaRequired(false);
      const nextSession = await fastApi.loadSession(apiBase);
      setSession(nextSession);
      onSessionChange?.(nextSession);
    }, "Signed in with FastAPI session cookie", "Signing in...", "saving");
  }

  async function register(event) {
    event.preventDefault();
    saveApiBase(apiBase);
    await run(async () => {
      await fastApi.register(apiBase, {
        ...registerForm,
        phone: registerForm.phone || null,
        location: registerForm.location || null
      });
      const nextSession = await fastApi.loadSession(apiBase);
      setSession(nextSession);
      onSessionChange?.(nextSession);
      setRegisterForm(initialRegister);
    }, "Tenant registered and signed in", "Creating tenant workspace...", "saving");
  }

  async function seedDemo() {
    saveApiBase(apiBase);
    await run(async () => {
      await fastApi.devSeed(apiBase);
      const nextSession = await fastApi.loadSession(apiBase);
      setSession(nextSession);
      onSessionChange?.(nextSession);
    }, "Demo tenant seeded and signed in", "Seeding demo workspace...", "saving");
  }

  async function logout() {
    await run(async () => {
      await fastApi.logout(apiBase);
      setSession(null);
      onSessionChange?.(null);
      setMfaRequired(false);
    }, "Logged out", "Ending session...", "saving");
  }

  function updateLogin(field, value) {
    setLoginForm((current) => ({ ...current, [field]: value }));
  }

  function updateRegister(field, value) {
    setRegisterForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="fastapi-workspace">
      {developerToolsEnabled && <section className="panel">
        <div className="panel-head">
          <div>
            <h2>FastAPI backend session</h2>
            <span className="muted">{status}</span>
          </div>
          <div className="topbar-actions">
            <button className="secondary-button icon-text-button" type="button" onClick={loadReadiness} disabled={isBusy}><Activity size={16} /> Check ops</button>
            <button className="secondary-button icon-text-button" type="button" onClick={loadSession} disabled={isBusy}><RefreshCcw size={16} /> Refresh</button>
            {session && <button className="secondary-button icon-text-button" type="button" onClick={logout} disabled={isBusy}><LogOut size={16} /> Logout</button>}
          </div>
        </div>
        <label className="filter-control api-base-control">
          API base
          <input value={apiBase} onChange={(event) => setApiBase(event.target.value.trim())} onBlur={() => saveApiBase(apiBase)} />
        </label>
      </section>}

      {!developerToolsEnabled && session && (
        <section className="workspace-session-bar">
          <div>
            <span className="status-dot" aria-hidden="true" />
            <span><strong>Secure session active</strong><small>Your workspace is connected and ready.</small></span>
          </div>
          <button className="secondary-button icon-text-button" type="button" onClick={logout} disabled={isBusy}><LogOut size={16} /> Sign out</button>
        </section>
      )}

      {error && (
        <Alert tone={status === "Sign in required" && !session ? "info" : "error"} title={status === "Sign in required" && !session ? "Sign in to continue" : "Workspace temporarily unavailable"}>
          {developerToolsEnabled ? error : status === "Sign in required" ? "Enter your account details to open your business workspace." : "We couldn't connect to your workspace. Please try again shortly."}
        </Alert>
      )}
      {isBusy && !session && !error && <LoadingBlock title="Opening your workspace" description="Checking your secure account session." />}
      {developerToolsEnabled && readiness && <ReadinessPanel readiness={readiness} />}

      {session ? (
        <AuthenticatedSession session={session} usageRows={usageRows} apiBase={apiBase} activeView={activeView} />
      ) : (
        <section className="split-grid">
          <form className="panel" onSubmit={login}>
            <div className="panel-head">
              <div>
                <p className="section-kicker">Welcome back</p>
                <h2>Sign in</h2>
              </div>
              <KeyRound size={18} aria-hidden="true" />
            </div>
            <div className="form-grid single-form-grid">
              <label>Email<input type="email" value={loginForm.email} onChange={(event) => updateLogin("email", event.target.value)} required /></label>
              <label>Password<input type="password" value={loginForm.password} onChange={(event) => updateLogin("password", event.target.value)} required /></label>
              <label>MFA code<input value={loginForm.mfa_code} onChange={(event) => updateLogin("mfa_code", event.target.value)} placeholder={mfaRequired ? "Required" : "Optional"} /></label>
              <div className="toolbar full-span">
                <span className="muted">Protected with secure session authentication.</span>
                <div className="topbar-actions">
                  {developerToolsEnabled && <button className="secondary-button icon-text-button" type="button" onClick={seedDemo} disabled={isBusy}><Server size={16} /> Seed demo</button>}
                  <button className="primary-button" type="submit" disabled={isBusy}>Sign in</button>
                </div>
              </div>
            </div>
          </form>

          <form className="panel" onSubmit={register}>
            <div className="panel-head">
              <div>
                <p className="section-kicker">New to TradeOS</p>
                <h2>Create your workspace</h2>
              </div>
              <UserPlus size={18} aria-hidden="true" />
            </div>
            <div className="form-grid single-form-grid">
              <label>Owner<input value={registerForm.owner_name} onChange={(event) => updateRegister("owner_name", event.target.value)} required /></label>
              <label>Business<input value={registerForm.business_name} onChange={(event) => updateRegister("business_name", event.target.value)} required /></label>
              <label>Email<input type="email" value={registerForm.email} onChange={(event) => updateRegister("email", event.target.value)} required /></label>
              <label>Password<input type="password" value={registerForm.password} onChange={(event) => updateRegister("password", event.target.value)} required /></label>
              <label>Phone<input value={registerForm.phone} onChange={(event) => updateRegister("phone", event.target.value)} /></label>
              <label>Location<input value={registerForm.location} onChange={(event) => updateRegister("location", event.target.value)} /></label>
              <div className="toolbar full-span">
                <span className="muted">Password must be at least 10 characters with letters and numbers.</span>
                <button className="primary-button" type="submit" disabled={isBusy}>Create workspace</button>
              </div>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function ReadinessPanel({ readiness }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Operational readiness</h2>
          <span className="muted">{readiness.environment} | {readiness.deployment_id} | {readiness.version}</span>
        </div>
        <StatusPill value={readiness.status} />
      </div>
      <div className="record-grid">
        {readiness.checks.map((check) => (
          <article className="record-card" key={check.name}>
            <strong>{check.name.replaceAll("_", " ")}</strong>
            <span><StatusPill value={check.status} /> {check.duration_ms} ms</span>
            <span className="muted">{check.detail}</span>
          </article>
        ))}
      </div>
      {readiness.warnings?.length > 0 && (
        <div className="permission-grid readiness-warnings">
          {readiness.warnings.map((warning) => <span key={warning.code}>{warning.code}</span>)}
        </div>
      )}
    </section>
  );
}

function AuthenticatedSession({ session, usageRows, apiBase, activeView }) {
  const tenant = session.tenantContext.tenant;
  const permissions = session.tenantContext.permissions;
  return (
    <>
      {activeView === "dashboard" && (
        <>
          <section className="metrics-grid">
            <MetricCard label="User" value={session.user.name} detail={session.user.email || "No email"} />
            <MetricCard label="Tenant" value={tenant.business_name} detail={tenant.slug} />
            <MetricCard label="Role" value={session.tenantContext.role} detail={`${permissions.length} permissions`} />
            <MetricCard label="Plan" value={session.tenantUsage.plan_name} detail={session.tenantUsage.plan_status} />
          </section>

          <section className="split-grid">
            <div className="panel">
              <div className="panel-head">
                <h2>Tenant context</h2>
                <StatusPill value={tenant.status} />
              </div>
              <div className="record-grid">
                <article className="record-card"><strong>Industry</strong><span className="muted">{tenant.industry}</span></article>
                <article className="record-card"><strong>Location</strong><span className="muted">{tenant.location || "Not set"}</span></article>
                <article className="record-card"><strong>Contact</strong><span className="muted">{tenant.contact_phone || tenant.whatsapp_phone || "Not set"}</span></article>
              </div>
            </div>

            <div className="panel">
              <div className="panel-head">
                <h2>Permissions</h2>
                <span className="muted">Server-derived role scope</span>
              </div>
              <div className="permission-grid">
                {permissions.map((permission) => <span key={permission}>{permission}</span>)}
              </div>
            </div>
          </section>

          <DataTable
            columns={[
              { key: "resource", label: "Resource", render: (row) => <strong>{row.resource}</strong> },
              { key: "used", label: "Used" },
              { key: "limit", label: "Limit" },
              { key: "remaining", label: "Remaining" }
            ]}
            rows={usageRows}
            empty="No usage data returned."
          />
        </>
      )}

      <FastApiDataView apiBase={apiBase} activeTab={activeView === "dashboard" ? "overview" : activeView} />
    </>
  );
}
