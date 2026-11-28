import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ClipboardList, Plus, RefreshCw, Search, Siren, X } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const statuses = ["reported", "triaged", "assigned", "in_progress", "resolved", "closed", "cancelled"] as const;
const severities = ["low", "moderate", "high", "critical"] as const;
const categories = ["weather", "flood", "fire", "medical", "infrastructure", "security", "other"] as const;
type Status = typeof statuses[number];
type Severity = typeof severities[number];
type Category = typeof categories[number];
type Member = { id: string; user: { name: string; email: string }; role: string; status: "active" | "suspended" };
type HistoryItem = { eventId: string; eventType: string; summary: string; createdAt: string; actorId?: { name?: string; email?: string } };
type Incident = {
  _id: string; incidentNumber: string; title: string; description: string; category: Category; severity: Severity; status: Status;
  location: { area: string; address?: string; latitude?: number; longitude?: number };
  reportedAt: string; createdAt: string; resolvedAt?: string | null; closedAt?: string | null;
  assignedMembershipId?: { _id: string; userId?: { name: string; email: string } } | string | null;
  reportedBy?: { name: string; email: string }; history?: HistoryItem[];
};
type PageResult = { data: { items: Incident[]; pagination: { page: number; limit: number; total: number; pages: number } } };
const transitions: Record<Status, Status[]> = {
  reported: ["triaged", "cancelled"], triaged: ["assigned", "in_progress", "cancelled"], assigned: ["in_progress", "triaged", "cancelled"],
  in_progress: ["resolved", "triaged"], resolved: ["closed", "in_progress"], closed: [], cancelled: [],
};
const label = (value: string) => value.replace(/_/g, " ");
const assignedId = (incident: Incident) => typeof incident.assignedMembershipId === "object" && incident.assignedMembershipId ? incident.assignedMembershipId._id : typeof incident.assignedMembershipId === "string" ? incident.assignedMembershipId : "";

async function api<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API_URL + path, { ...options, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...options.headers } });
  const body = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? "The request could not be completed.");
  return body as T;
}

export function IncidentManagement({ onBack, initialIncidentId }: { onBack: () => void; initialIncidentId?: string }) {
  const { session } = useAuth();
  const [items, setItems] = useState<Incident[]>([]);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("other");
  const [newSeverity, setNewSeverity] = useState<Severity>("moderate");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const canWrite = ["owner", "admin", "dispatcher", "field_coordinator"].includes(session?.organization.role ?? "");
  const canAssign = ["owner", "admin", "dispatcher"].includes(session?.organization.role ?? "");

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "12" });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      const result = await api<PageResult>("/api/incidents?" + params.toString(), session.accessToken);
      setItems(result.data.items); setTotal(result.data.pagination.total); setPages(Math.max(1, result.data.pagination.pages));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load incidents."); }
    finally { setLoading(false); }
  }, [session, page, search, status, severity]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!session || !canAssign) return;
    api<{ data: { items: Member[] } }>("/api/organizations/members?page=1&limit=100&status=active", session.accessToken)
      .then((result) => setMembers(result.data.items))
      .catch(() => setMembers([]));
  }, [session, canAssign]);

  const refreshSelected = useCallback(async (id: string) => {
    if (!session) return;
    const result = await api<{ data: { incident: Incident } }>("/api/incidents/" + id, session.accessToken);
    setSelected(result.data.incident);
  }, [session]);

  const createIncident = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api<{ data: { incident: Incident } }>("/api/incidents", session.accessToken, {
        method: "POST", body: JSON.stringify({ title, description, category, severity: newSeverity, location: { area, ...(address.trim() ? { address } : {}) } }),
      });
      setCreating(false); setTitle(""); setDescription(""); setArea(""); setAddress(""); setNotice("Incident " + result.data.incident.incidentNumber + " was reported.");
      setPage(1); await load(); await refreshSelected(result.data.incident._id);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to report incident."); }
    finally { setBusy(false); }
  };

  const changeStatus = async (toStatus: Status) => {
    if (!session || !selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/incidents/" + selected._id + "/transitions", session.accessToken, { method: "POST", body: JSON.stringify({ toStatus }) });
      await refreshSelected(selected._id); await load(); setNotice("Incident status updated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update incident."); }
    finally { setBusy(false); }
  };

  const changeAssignment = async (membershipId: string) => {
    if (!session || !selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/incidents/" + selected._id + "/assignment", session.accessToken, { method: "PATCH", body: JSON.stringify({ membershipId: membershipId || null }) });
      await refreshSelected(selected._id); await load(); setNotice("Incident assignment updated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update assignment."); }
    finally { setBusy(false); }
  };

  useEffect(() => { if (initialIncidentId) void refreshSelected(initialIncidentId); }, [initialIncidentId, refreshSelected]);

  const allowedTransitions = useMemo(() => selected ? transitions[selected.status] : [], [selected]);
  const currentAssignee = selected && typeof selected.assignedMembershipId === "object" && selected.assignedMembershipId ? selected.assignedMembershipId.userId?.name ?? "Assigned member" : "Unassigned";

  return <section className="content incident-page">
    <div className="heading"><div><div className="eyebrow"><Siren size={14}/> INCIDENT OPERATIONS · TENANT SCOPED</div><h1>Incident management</h1><p>Report, classify, assign and track incidents through a guarded lifecycle.</p></div><button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button></div>
    <div className="incident-toolbar">
      <div className="incident-filters">
        <label className="incident-search"><Search size={15}/><input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Search ID, title or area"/></label>
        <select aria-label="Filter by status" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select>
        <select aria-label="Filter by severity" value={severity} onChange={(e) => { setPage(1); setSeverity(e.target.value); }}><option value="">All severities</option>{severities.map((value) => <option key={value} value={value}>{value}</option>)}</select>
      </div>
      <div className="incident-actions"><span>{total} records</span><button className="icon-button" onClick={() => void load()} aria-label="Refresh incidents"><RefreshCw size={15}/></button>{canWrite && <button className="auth-submit incident-new" onClick={() => { setCreating((value) => !value); setSelected(null); }}><Plus size={15}/> Report incident</button>}</div>
    </div>
    {error && <div className="access-alert error" role="alert">{error}</div>}
    {notice && <div className="access-alert success" role="status">{notice}</div>}
    {creating && <form className="incident-create access-card" onSubmit={createIncident}>
      <div className="access-card-title"><div className="access-icon"><Plus size={18}/></div><div><b>New incident report</b><small>Only the authenticated organization is used as tenant scope</small></div><button type="button" className="icon-button" onClick={() => setCreating(false)} aria-label="Close form"><X size={15}/></button></div>
      <div className="incident-form-grid">
        <label>Incident title<input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={4} maxLength={160} placeholder="Describe the incident"/></label>
        <label>Area / district<input value={area} onChange={(e) => setArea(e.target.value)} required minLength={2} maxLength={160} placeholder="District or operational area"/></label>
        <label>Category<select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{categories.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
        <label>Severity<select value={newSeverity} onChange={(e) => setNewSeverity(e.target.value as Severity)}>{severities.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label className="incident-wide">Address / landmark<input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={240} placeholder="Optional location detail"/></label>
        <label className="incident-wide">Description<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} rows={3} placeholder="Context, observed impact and initial notes"/></label>
      </div>
      <button className="auth-submit" disabled={busy}>{busy ? "Saving…" : "Create incident report"}</button>
      <p className="incident-disclaimer">Demonstration workflow only. Do not enter sensitive personal or medical information.</p>
    </form>}
    <div className="incident-layout">
      <article className="access-card incident-list-card">
        <div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>Incident register</b><small>Newest reports first · {total} total</small></div></div>
        {loading ? <p className="access-muted">Loading incidents…</p> : items.length === 0 ? <p className="access-empty">No incidents match these filters.</p> : <div className="incident-list">
          {items.map((item) => <button type="button" className={"incident-list-item " + (selected?._id === item._id ? "selected" : "")} key={item._id} onClick={() => { setCreating(false); void refreshSelected(item._id); }}>
            <div className="incident-list-top"><b>{item.incidentNumber}</b><span className={"severity " + item.severity}>{item.severity}</span></div>
            <strong>{item.title}</strong><small>{item.location.area} · {label(item.category)}</small>
            <div className="incident-list-bottom"><span className={"incident-status " + item.status}>{label(item.status)}</span><time>{new Date(item.createdAt).toLocaleString()}</time></div>
          </button>)}
        </div>}
        <div className="member-pagination"><span>Page {page} of {pages}</span><div><button disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>‹</button><button disabled={page >= pages} onClick={() => setPage((v) => Math.min(pages, v + 1))}>›</button></div></div>
      </article>
      <article className="access-card incident-detail-card">
        {!selected ? <div className="incident-empty-detail"><Siren size={28}/><b>Select an incident</b><span>Choose a report to inspect its details, lifecycle and history.</span></div> : <>
          <div className="incident-detail-head"><div><span className="eyebrow">{selected.incidentNumber}</span><h2>{selected.title}</h2><p>{selected.location.area}{selected.location.address ? " · " + selected.location.address : ""}</p></div><span className={"severity " + selected.severity}>{selected.severity}</span></div>
          <div className="incident-facts"><div><small>CATEGORY</small><b>{label(selected.category)}</b></div><div><small>STATUS</small><b className={"incident-status " + selected.status}>{label(selected.status)}</b></div><div><small>REPORTED</small><b>{new Date(selected.reportedAt).toLocaleString()}</b></div><div><small>REPORTED BY</small><b>{selected.reportedBy?.name ?? "Organization member"}</b></div></div>
          {selected.description && <p className="incident-description">{selected.description}</p>}
          {canAssign && <div className="incident-assignment"><label>Assigned responder<select disabled={busy || selected.status === "closed" || selected.status === "cancelled"} value={assignedId(selected)} onChange={(e) => void changeAssignment(e.target.value)}><option value="">Unassigned</option>{members.map((member) => <option key={member.id} value={member.id}>{member.user.name} · {label(member.role)}</option>)}</select></label><small>Only active members of this organization can be assigned.</small></div>}
          <div className="incident-transition"><b>Lifecycle actions</b><div>{allowedTransitions.length ? allowedTransitions.map((next) => <button key={next} disabled={busy} onClick={() => void changeStatus(next)}>{label(next)}</button>) : <span>This incident is in a terminal state.</span>}</div></div>
          <div className="incident-history"><b>Incident history</b>{(selected.history ?? []).slice().reverse().map((event) => <div className="incident-history-item" key={event.eventId}><i/><div><strong>{event.summary}</strong><small>{event.actorId?.name ?? "Organization member"} · {new Date(event.createdAt).toLocaleString()}</small></div></div>)}</div>
        </>}
      </article>
    </div>
    <p className="incident-disclaimer">ReliefGrid is a software demonstration, not a live emergency response service. Records and workflows do not contact emergency services or dispatch responders.</p>
  </section>;
}
