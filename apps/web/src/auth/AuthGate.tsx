import { isOrganizationSlug, isStrongPassword } from "./validation.js";
import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Organization = { id: string; name: string; slug: string; role: string; membershipId?: string };
type Session = { accessToken: string; expiresIn: number; user: { id: string; name: string; email: string }; organization: Organization; organizations?: Organization[] };
type AuthContextValue = { session: Session | null; logout: () => Promise<void>; switchOrganization: (membershipId: string) => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthGate.");
  return context;
};

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options, credentials: "include",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? "The request could not be completed.");
  return body as T;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    request<{ data: Session }>("/api/auth/refresh", { method: "POST" })
      .then(async (result) => {
        const profile = await request<{ data: { organizations: Organization[] } }>("/api/auth/me", {}, result.data.accessToken);
        if (active) setSession({ ...result.data, organizations: profile.data.organizations });
      })
      .catch(() => { if (active) setSession(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const logout = async () => {
    try { await request("/api/auth/logout", { method: "POST" }); } finally { setSession(null); }
  };

  const switchOrganization = async (membershipId: string) => {
    if (!session) return;
    const result = await request<{ data: Session }>("/api/auth/switch-organization", { method: "POST", body: JSON.stringify({ membershipId }) }, session.accessToken);
    const profile = await request<{ data: { organizations: Organization[] } }>("/api/auth/me", {}, result.data.accessToken);
    setSession({ ...result.data, organizations: profile.data.organizations });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    if (mode === "login" && !isOrganizationSlug(String(form.get("organizationSlug")))) { setError("Enter a valid organization slug."); setBusy(false); return; }
    if (mode === "register" && !isStrongPassword(String(form.get("password")))) { setError("Use a password with at least 12 characters."); setBusy(false); return; }
    const payload = mode === "login"
      ? { email: String(form.get("email")), password: String(form.get("password")), organizationSlug: String(form.get("organizationSlug")) }
      : { name: String(form.get("name")), email: String(form.get("email")), password: String(form.get("password")), organizationName: String(form.get("organizationName")) };
    try {
      const result = await request<{ data: Session }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(payload) });
      const profile = await request<{ data: { organizations: Organization[] } }>("/api/auth/me", {}, result.data.accessToken);
      setSession({ ...result.data, organizations: profile.data.organizations });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally { setBusy(false); }
  };

  const value = useMemo(() => ({ session, logout, switchOrganization }), [session]);
  if (loading) return <div className="auth-loading"><div className="auth-mark">R</div><span>Restoring secure workspace…</span></div>;
  if (!session) return <main className="auth-shell"><section className="auth-panel"><div className="auth-brand"><div className="auth-mark">R</div><div><strong>ReliefGrid</strong><span>RESPONSE NETWORK</span></div></div><div className="auth-eyebrow">SECURE OPERATIONS WORKSPACE</div><h1>{mode === "login" ? "Welcome back" : "Create your organization"}</h1><p className="auth-description">{mode === "login" ? "Sign in to access your organization’s response workspace." : "Set up your organization and create its first owner account."}</p><div className="auth-tabs"><button className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setError(""); }}>Sign in</button><button className={mode === "register" ? "selected" : ""} onClick={() => { setMode("register"); setError(""); }}>Create account</button></div><form onSubmit={submit} className="auth-form">{mode === "register" && <><label>Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Full name"/></label><label>Organization name<input name="organizationName" required minLength={2} maxLength={120} placeholder="e.g. North District Response"/></label></>}<label>Work email<input name="email" type="email" required autoComplete="email" placeholder="you@organization.org"/></label>{mode === "login" && <label>Organization slug<input name="organizationSlug" required pattern="[a-z0-9-]+" placeholder="north-district-response"/></label>}<label>Password<input name="password" type="password" required minLength={mode === "register" ? 12 : 1} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "At least 12 characters" : "Your password"}/></label>{error && <div className="auth-error" role="alert">{error}</div>}<button className="auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in securely" : "Create secure workspace"}</button></form><div className="auth-foot"><span><i/> Encrypted session · Organization-scoped access</span><small>DEMONSTRATION SOFTWARE · NOT AN EMERGENCY SERVICE</small></div></section><aside className="auth-aside"><div className="auth-aside-content"><div className="auth-orbit">◎</div><span>COORDINATION STARTS HERE</span><h2>One secure workspace for every response organization.</h2><p>Identity, membership and access boundaries are enforced by the platform—not by client-supplied organization identifiers.</p><div className="auth-feature"><b>01</b><span>Tenant-aware identity and roles</span></div><div className="auth-feature"><b>02</b><span>Short-lived access and rotating sessions</span></div><div className="auth-feature"><b>03</b><span>Verified membership on protected requests</span></div></div></aside></main>;
  return <AuthContext.Provider value={value}>{session.organizations && session.organizations.length > 1 && <div className="org-switcher"><span>WORKSPACE</span><select aria-label="Switch organization" value={session.organization.id} onChange={(event) => { const item = session.organizations?.find((org) => org.id === event.target.value); if (item?.membershipId) void switchOrganization(item.membershipId); }}>{session.organizations.map((org) => <option key={org.id} value={org.id}>{org.name} · {org.role}</option>)}</select></div>}{children}</AuthContext.Provider>;
}
