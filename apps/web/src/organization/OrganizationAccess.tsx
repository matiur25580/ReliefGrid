import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Building2, Check, ChevronLeft, ChevronRight, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const roles = ["owner", "admin", "dispatcher", "field_coordinator", "analyst", "viewer"] as const;
type Role = typeof roles[number];
type Member = {
  id: string;
  user: { id: string; name: string; email: string; status: string; lastLoginAt: string | null };
  role: Role;
  status: "active" | "suspended";
  joinedAt: string;
};
type Organization = { name: string; slug: string; status: string; createdAt: string };

async function api<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers },
  });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? "The request could not be completed.");
  return body as T;
}

export function OrganizationAccess({ onBack }: { onBack: () => void }) {
  const { session } = useAuth();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canManage = session?.organization.role === "owner" || session?.organization.role === "admin";
  const isOwner = session?.organization.role === "owner";

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true); setError("");
    try {
      const [orgResult, memberResult] = await Promise.all([
        api<{ data: { organization: Organization } }>("/api/organizations/current", session.accessToken),
        api<{ data: { items: Member[]; pagination: { pages: number; total: number } } }>(`/api/organizations/members?page=${page}&limit=10&search=${encodeURIComponent(search)}`, session.accessToken),
      ]);
      setOrganization(orgResult.data.organization);
      setName(orgResult.data.organization.name);
      setSlug(orgResult.data.organization.slug);
      setMembers(memberResult.data.items);
      setPages(Math.max(1, memberResult.data.pagination.pages));
      setTotal(memberResult.data.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load organization settings.");
    } finally { setLoading(false); }
  }, [session, page, search]);

  useEffect(() => { void load(); }, [load]);

  const saveOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await api<{ data: { organization: Organization } }>("/api/organizations/current", session.accessToken, {
        method: "PATCH", body: JSON.stringify({ name, slug }),
      });
      setOrganization(result.data.organization);
      setNotice("Organization settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save organization settings.");
    } finally { setSaving(false); }
  };

  const updateMember = async (member: Member, changes: { role?: Role; status?: "active" | "suspended" }) => {
    if (!session) return;
    setError(""); setNotice("");
    try {
      await api(`/api/organizations/members/${member.id}`, session.accessToken, { method: "PATCH", body: JSON.stringify(changes) });
      setNotice(`${member.user.name}'s membership was updated.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update membership.");
    }
  };

  return <section className="content access-page">
    <div className="heading">
      <div><div className="eyebrow"><ShieldCheck size={14}/> TENANT ADMINISTRATION</div><h1>Organization & access</h1><p>Manage workspace identity, membership roles and access status.</p></div>
      <button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button>
    </div>
    {error && <div className="access-alert error" role="alert">{error}</div>}
    {notice && <div className="access-alert success" role="status"><Check size={15}/>{notice}</div>}
    <div className="access-grid">
      <article className="access-card organization-card">
        <div className="access-card-title"><div className="access-icon"><Building2 size={18}/></div><div><b>Organization profile</b><small>Tenant identity and workspace details</small></div></div>
        {loading && !organization ? <p className="access-muted">Loading organization…</p> : <form className="access-form" onSubmit={saveOrganization}>
          <label>Organization name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required disabled={!canManage}/></label>
          <label>Organization slug<input value={slug} onChange={(event) => setSlug(event.target.value)} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" minLength={3} maxLength={48} required disabled={!canManage}/><small>Used to identify the organization during sign-in.</small></label>
          <div className="access-meta"><span>Status</span><b>{organization?.status ?? "—"}</b></div>
          <div className="access-meta"><span>Created</span><b>{organization?.createdAt ? new Date(organization.createdAt).toLocaleDateString() : "—"}</b></div>
          {canManage && <button className="auth-submit" disabled={saving}>{saving ? "Saving…" : "Save organization settings"}</button>}
          {!canManage && <p className="access-muted">Your role has read-only organization access.</p>}
        </form>}
      </article>
      <article className="access-card members-card">
        <div className="access-card-title"><div className="access-icon"><Users size={18}/></div><div><b>Organization members</b><small>{total} membership records · current tenant only</small></div><button className="icon-button" onClick={() => void load()} aria-label="Refresh members"><RefreshCw size={15}/></button></div>
        <div className="member-toolbar"><div className="member-search"><Search size={15}/><input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Search name or email"/></div><span>{total} total</span></div>
        {loading ? <p className="access-muted">Loading members…</p> : members.length === 0 ? <p className="access-empty">No members match this search.</p> : <div className="member-list">
          {members.map((member) => {
            const currentMembershipId = session?.organizations?.find((org) => org.id === session.organization.id)?.membershipId;
            const isSelf = member.id === currentMembershipId;
            const privilegedTarget = member.role === "owner" || member.role === "admin";
            const editable = Boolean(canManage && !isSelf && (isOwner || !privilegedTarget));
            return <div className="member-row" key={member.id}>
              <div className="member-avatar">{member.user.name.slice(0, 2).toUpperCase()}</div>
              <div className="member-identity"><b>{member.user.name}{isSelf ? " · You" : ""}</b><small>{member.user.email}</small><small>Joined {new Date(member.joinedAt).toLocaleDateString()}</small></div>
              <div className="member-controls">
                <select aria-label={`Role for ${member.user.name}`} value={member.role} disabled={!editable} onChange={(event) => void updateMember(member, { role: event.target.value as Role })}>
                  {roles.filter((role) => isOwner || role !== "owner" && role !== "admin").map((role) => <option key={role} value={role}>{role.replace("_", " ")}</option>)}
                </select>
                <button className={`member-status ${member.status}`} disabled={!editable || member.role === "owner" && !isOwner} onClick={() => void updateMember(member, { status: member.status === "active" ? "suspended" : "active" })}>{member.status}</button>
              </div>
            </div>;
          })}
        </div>}
        <div className="member-pagination"><span>Page {page} of {pages}</span><div><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft size={16}/></button><button disabled={page >= pages} onClick={() => setPage((value) => Math.min(pages, value + 1))} aria-label="Next page"><ChevronRight size={16}/></button></div></div>
      </article>
    </div>
    <p className="access-footnote">Access changes take effect on the next protected API request. Owner safeguards prevent self-editing and preserve at least one active organization owner.</p>
  </section>;
}
