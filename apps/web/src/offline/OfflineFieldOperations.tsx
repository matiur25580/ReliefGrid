import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Cloud, CloudOff, RefreshCw, ShieldAlert, Trash2, UploadCloud } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Severity = "low" | "moderate" | "high" | "critical";
type Category = "weather" | "flood" | "fire" | "medical" | "infrastructure" | "security" | "other";
type IncidentDraftPayload = { title: string; description: string; category: Category; severity: Severity; location: { area: string; address?: string } };
type DraftState = "queued" | "syncing" | "synced" | "needs_attention";
type OfflineDraft = { id: string; payload: IncidentDraftPayload; state: DraftState; createdAt: string; updatedAt: string; error?: string; serverIncidentId?: string; serverIncidentNumber?: string };
type IncidentResponse = { data: { incident: { _id: string; incidentNumber: string } } };
const categories: Category[] = ["weather", "flood", "fire", "medical", "infrastructure", "security", "other"];
const severities: Severity[] = ["low", "moderate", "high", "critical"];
const storageKey = (organizationId: string, userId: string) => "reliefgrid:offline-incidents:" + organizationId + ":" + userId;

function readDrafts(key: string): OfflineDraft[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is OfflineDraft => Boolean(item && typeof item.id === "string" && item.payload && typeof item.payload.title === "string" && ["queued", "syncing", "synced", "needs_attention"].includes(item.state)));
  } catch { return []; }
}

export function OfflineFieldOperations({ onBack }: { onBack: () => void }) {
  const { session } = useAuth();
  const key = session ? storageKey(session.organization.id, session.user.id) : "";
  const [drafts, setDrafts] = useState<OfflineDraft[]>([]);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<IncidentDraftPayload>({ title: "", description: "", category: "flood", severity: "moderate", location: { area: "", address: "" } });

  const persist = useCallback((next: OfflineDraft[]) => {
    setDrafts(next);
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { setError("This browser could not save the local queue. Check available storage and try again."); }
  }, [key]);

  useEffect(() => { if (key) setDrafts(readDrafts(key)); }, [key]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  const saveDraft = (event: FormEvent) => {
    event.preventDefault(); setError(""); setNotice("");
    if (form.title.trim().length < 4 || form.location.area.trim().length < 2) {
      setError("Enter an incident title (at least 4 characters) and an operational area (at least 2 characters)."); return;
    }
    const now = new Date().toISOString();
    const draft: OfflineDraft = {
      id: crypto.randomUUID(),
      payload: { title: form.title.trim(), description: form.description.trim(), category: form.category, severity: form.severity,
        location: { area: form.location.area.trim(), ...(form.location.address?.trim() ? { address: form.location.address.trim() } : {}) } },
      state: "queued", createdAt: now, updatedAt: now,
    };
    persist([draft, ...drafts]);
    setForm({ title: "", description: "", category: "flood", severity: "moderate", location: { area: "", address: "" } });
    setNotice(online ? "Draft saved locally. Sync it when you are ready." : "Saved on this device. It will remain queued until a connection is available.");
  };

  const syncQueue = async () => {
    if (!session || !online || busy) return;
    setBusy(true); setError(""); setNotice("");
    let next = [...drafts];
    for (const draft of next.filter(item => item.state === "queued")) {
      next = next.map(item => item.id === draft.id ? { ...item, state: "syncing", error: undefined, updatedAt: new Date().toISOString() } : item);
      persist(next);
      try {
        const response = await fetch(API_URL + "/api/incidents", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.accessToken, "Idempotency-Key": draft.id },
          body: JSON.stringify(draft.payload),
        });
        const body = response.status === 204 ? null : await response.json();
        if (!response.ok) {
          const message = body?.error?.message ?? "The server rejected this incident.";
          const attention = response.status === 409 || (response.status >= 400 && response.status < 500 && response.status !== 429);
          next = next.map(item => item.id === draft.id ? { ...item, state: attention ? "needs_attention" : "queued", error: message, updatedAt: new Date().toISOString() } : item);
        } else {
          const result = body as IncidentResponse;
          next = next.map(item => item.id === draft.id ? { ...item, state: "synced", error: undefined, serverIncidentId: result.data.incident._id, serverIncidentNumber: result.data.incident.incidentNumber, updatedAt: new Date().toISOString() } : item);
        }
      } catch {
        next = next.map(item => item.id === draft.id ? { ...item, state: "queued", error: "Network unavailable. The draft is safe on this device.", updatedAt: new Date().toISOString() } : item);
      }
      persist(next);
    }
    setBusy(false); setNotice("Sync attempt finished. Review any items marked attention required.");
  };

  const removeDraft = (id: string) => persist(drafts.filter(item => item.id !== id));
  const queuedCount = drafts.filter(item => item.state === "queued").length;
  const syncedCount = drafts.filter(item => item.state === "synced").length;
  const attentionCount = drafts.filter(item => item.state === "needs_attention").length;

  return <section className="content offline-content">
    <div className="heading"><div><button className="subtle-button" onClick={onBack}><ArrowLeft size={14}/> Back to overview</button><div className="eyebrow offline-eyebrow"><Cloud size={14}/> FIELD WORKSPACE</div><h1>Offline-aware field operations</h1><p>Capture incident drafts without a connection, then review and sync them deliberately.</p></div><div className={"connection-pill " + (online ? "online" : "offline")}><i/>{online ? "Connection available" : "Offline mode"}</div></div>
    <div className="notice offline-notice"><ShieldAlert/><div><b>Local-first safety boundary</b><span>Drafts stay in this browser and are scoped to the signed-in organization and user. Do not enter personal, beneficiary or medical information. This is not an emergency dispatch channel.</span></div></div>
    {error && <div className="offline-message error" role="alert">{error}</div>}
    {notice && <div className="offline-message success" role="status">{notice}</div>}
    <div className="offline-stats"><article><span>Queued</span><strong>{queuedCount}</strong></article><article><span>Synced</span><strong>{syncedCount}</strong></article><article><span>Needs attention</span><strong>{attentionCount}</strong></article><article><span>Stored on device</span><strong>{drafts.length}</strong></article></div>
    <div className="offline-grid">
      <article className="offline-panel">
        <div className="card-heading"><div><b>New field incident draft</b><small>Saved locally before server submission</small></div><CloudOff size={17}/></div>
        <form className="offline-form" onSubmit={saveDraft}>
          <label>Incident title<input value={form.title} maxLength={160} onChange={event => setForm(value => ({ ...value, title: event.target.value }))} placeholder="e.g. Road access blocked near..." required minLength={4}/></label>
          <label>Operational area<input value={form.location.area} maxLength={160} onChange={event => setForm(value => ({ ...value, location: { ...value.location, area: event.target.value } }))} placeholder="District, ward or field sector" required minLength={2}/></label>
          <label>Address / landmark <span className="optional-label">Optional</span><input value={form.location.address ?? ""} maxLength={240} onChange={event => setForm(value => ({ ...value, location: { ...value.location, address: event.target.value } }))} placeholder="Non-sensitive location description"/></label>
          <div className="offline-fields">
            <label>Category<select value={form.category} onChange={event => setForm(value => ({ ...value, category: event.target.value as Category }))}>{categories.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label>Reported severity<select value={form.severity} onChange={event => setForm(value => ({ ...value, severity: event.target.value as Severity }))}>{severities.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          </div>
          <label>Description<textarea value={form.description} maxLength={4000} onChange={event => setForm(value => ({ ...value, description: event.target.value }))} rows={4} placeholder="Operational facts only. Avoid personal or medical details."/></label>
          <button className="primary-button" type="submit"><UploadCloud size={15}/> Save draft on this device</button>
        </form>
      </article>
      <article className="offline-panel">
        <div className="card-heading"><div><b>Sync queue</b><small>Explicit, authenticated submission with retry protection</small></div><button className="subtle-button" disabled={!online || busy || queuedCount === 0} onClick={() => void syncQueue()}><RefreshCw size={14}/> {busy ? "Syncing..." : "Sync queued"}</button></div>
        {drafts.length === 0 ? <div className="offline-empty">No field drafts on this device yet.</div> : <div className="offline-list">{drafts.map(draft => <article className="offline-draft" key={draft.id}>
          <div className="offline-draft-top"><div><b>{draft.payload.title}</b><small>{draft.payload.location.area} · {new Date(draft.createdAt).toLocaleString()}</small></div><span className={"draft-state " + draft.state}>{draft.state.replace("_", " ")}</span></div>
          <p>{draft.payload.category} · {draft.payload.severity} · {draft.payload.description || "No additional description"}</p>
          {draft.error && <div className="draft-error">{draft.error}</div>}
          {draft.serverIncidentNumber && <div className="draft-success">Created as {draft.serverIncidentNumber}</div>}
          <div className="draft-actions"><button className="danger-link" onClick={() => removeDraft(draft.id)}><Trash2 size={13}/> Remove local copy</button></div>
        </article>)}</div>}
      </article>
    </div>
    <p className="offline-footnote">Sync requires an authenticated connection. Local browser storage can be cleared by the user or browser; this workspace does not guarantee background delivery, cross-device sync, encrypted-at-rest storage, or automatic dispatch.</p>
  </section>;
}
