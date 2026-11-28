import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Building2, RefreshCw, ShieldAlert, Users } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Shelter = { _id: string; code: string; name: string; type: string; area: string; address: string; capacity: number; occupied: number; status: "open" | "full" | "closed" | "maintenance"; notes?: string };
type ApiResult = { data: { items: Shelter[]; summary: { shelters: number; capacity: number; occupied: number; open: number; full: number } } };

export function ShelterManagement({ onBack }: { onBack: () => void }) {
  const { session } = useAuth();
  const [items, setItems] = useState<Shelter[]>([]);
  const [summary, setSummary] = useState({ shelters: 0, capacity: 0, occupied: 0, open: 0, full: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState("");
  const [delta, setDelta] = useState("1");
  const [reason, setReason] = useState("");
  const [form, setForm] = useState({ code: "", name: "", type: "community", area: "", address: "", capacity: "50", notes: "" });

  const api = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(API_URL + path, { ...init, headers: { Authorization: "Bearer " + session?.accessToken, "Content-Type": "application/json", ...init.headers } });
    const body = await response.json();
    if (!response.ok) throw new Error(body?.error?.message ?? "Request failed.");
    return body as T;
  }, [session]);

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true); setError("");
    try {
      const result = await api<ApiResult>("/api/shelters?limit=100");
      setItems(result.data.items); setSummary(result.data.summary);
      setSelected(current => result.data.items.some(item => item._id === current) ? current : result.data.items[0]?._id ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load shelter records."); }
    finally { setLoading(false); }
  }, [api, session]);

  useEffect(() => { void refresh(); }, [refresh]);

  const createShelter = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setNotice("");
    try {
      await api("/api/shelters", { method: "POST", body: JSON.stringify({
        code: form.code, name: form.name, type: form.type, capacity: Number(form.capacity), notes: form.notes,
        location: { area: form.area, address: form.address },
      }) });
      setForm({ code: "", name: "", type: "community", area: "", address: "", capacity: "50", notes: "" });
      setNotice("Shelter registered."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to register shelter."); }
  };

  const updateOccupancy = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selected) return;
    setError(""); setNotice("");
    try {
      await api("/api/shelters/" + selected + "/occupancy", { method: "POST", body: JSON.stringify({ delta: Number(delta), reason }) });
      setNotice("Occupancy ledger updated."); setDelta("1"); setReason(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update occupancy."); }
  };

  const selectedShelter = items.find(item => item._id === selected);
  const occupancyPercent = (shelter: Shelter) => Math.min(100, Math.round((shelter.occupied / shelter.capacity) * 100));
  return <section className="content inventory-page">
    <div className="heading"><div><div className="eyebrow"><Building2 size={14}/> SHELTER OPERATIONS · TENANT SCOPED</div><h1>Shelter & evacuation management</h1><p>Maintain shelter capacity, availability and aggregate occupancy records.</p></div><button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button></div>
    <div className="notice"><ShieldAlert/><div><b>Aggregate demonstration records only</b><span>Do not enter evacuee names, health details or other personal data. Capacity and occupancy are operator-entered and are not verified live conditions.</span></div></div>
    {error && <div className="access-alert error" role="alert">{error}</div>}{notice && <div className="access-alert success" role="status">{notice}</div>}
    <div className="inventory-metrics">
      <article><small>REGISTERED SHELTERS</small><b>{summary.shelters}</b></article>
      <article><small>AVAILABLE PLACES</small><b>{Math.max(0, summary.capacity - summary.occupied).toLocaleString()}</b></article>
      <article><small>RECORDED OCCUPANCY</small><b>{summary.occupied.toLocaleString()}</b></article>
      <article><small>OPEN / FULL</small><b>{summary.open} / {summary.full}</b></article>
    </div>
    <form className="access-card inventory-form" onSubmit={createShelter}>
      <div className="access-card-title"><div className="access-icon"><Building2 size={18}/></div><div><b>Register a shelter</b><small>Unique organization-scoped shelter code and capacity</small></div></div>
      <div className="incident-form-grid">
        <label>Shelter code<input required minLength={3} maxLength={24} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="SHELTER-NORTH-01"/></label>
        <label>Name<input required minLength={2} maxLength={140} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="North community shelter"/></label>
        <label>Type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{["community", "school", "healthcare", "temporary", "other"].map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <label>Area / district<input required minLength={2} maxLength={160} value={form.area} onChange={e => setForm({ ...form, area: e.target.value })} placeholder="North District"/></label>
        <label>Address<input maxLength={240} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Optional location description"/></label>
        <label>Capacity (people)<input type="number" required min="1" max="100000" value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })}/></label>
      </div>
      <label>Operational notes<input maxLength={500} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Optional non-personal operational notes"/></label>
      <button className="primary-button" type="submit">Register shelter</button>
    </form>
    <div className="inventory-layout">
      <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Building2 size={18}/></div><div><b>Shelter directory</b><small>{items.length} shelters in this organization</small></div><button className="icon-button" onClick={() => void refresh()} aria-label="Refresh shelters"><RefreshCw size={15}/></button></div>
        {loading ? <p className="access-muted">Loading shelters…</p> : items.length === 0 ? <p className="access-empty">No shelters registered yet.</p> : items.map(item => <button key={item._id} className={"inventory-item " + (selected === item._id ? "selected" : "")} onClick={() => setSelected(item._id)}>
          <span><b>{item.name}</b><small>{item.code} · {item.area} · {item.type}</small></span><strong>{item.occupied}/{item.capacity}</strong><em>{item.status.toUpperCase()} · {occupancyPercent(item)}%</em>
        </button>)}
      </article>
      <div className="inventory-detail">
        <form className="access-card inventory-form" onSubmit={updateOccupancy}>
          <div className="access-card-title"><div className="access-icon"><Users size={18}/></div><div><b>Record aggregate occupancy</b><small>Positive = arrivals · negative = departures</small></div></div>
          <label>Shelter<select required value={selected} onChange={e => setSelected(e.target.value)}><option value="">Select shelter</option>{items.map(item => <option key={item._id} value={item._id}>{item.code} · {item.name}</option>)}</select></label>
          {selectedShelter && <p className="access-muted">Current: {selectedShelter.occupied} / {selectedShelter.capacity} · {selectedShelter.status}</p>}
          <label>People change<input type="number" required min="-100000" max="100000" step="1" value={delta} onChange={e => setDelta(e.target.value)}/></label>
          <label>Reason<input maxLength={240} value={reason} onChange={e => setReason(e.target.value)} placeholder="Optional aggregate movement reason"/></label>
          <button className="primary-button" type="submit" disabled={!selected}>Post occupancy update</button>
        </form>
        {selectedShelter && <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Building2 size={18}/></div><div><b>{selectedShelter.name}</b><small>{selectedShelter.area} · {selectedShelter.address || "Address not set"}</small></div></div>
          <div className="inventory-row"><div><b>Capacity utilization</b><small>{selectedShelter.occupied} recorded occupants of {selectedShelter.capacity}</small></div><span className="inventory-state">{occupancyPercent(selectedShelter)}%</span></div>
          <div className="inventory-row"><div><b>Availability</b><small>Places remaining based on operator-entered counts</small></div><span className="inventory-state">{Math.max(0, selectedShelter.capacity - selectedShelter.occupied)}</span></div>
          <div className="inventory-row"><div><b>Operational status</b><small>Availability is not a live safety assessment</small></div><span className="inventory-state">{selectedShelter.status}</span></div>
        </article>}
      </div>
    </div>
    <p className="incident-disclaimer">The occupancy ledger stores aggregate integer counts and membership/timestamp metadata only. It does not register individual evacuees, assign beds, verify shelter conditions or connect to public emergency services.</p>
  </section>;
}
