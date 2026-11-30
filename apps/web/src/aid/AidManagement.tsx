import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ClipboardList, PackageCheck, RefreshCw, ShieldAlert } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type AidStatus = "submitted" | "under_review" | "approved" | "rejected" | "partially_fulfilled" | "fulfilled" | "cancelled";
type InventoryItem = { _id: string; sku: string; name: string; category: string; unit: string };
type Warehouse = { _id: string; code: string; name: string; active: boolean };
type AidLine = { _id: string; itemName: string; category: string; quantity: number; unit: string; inventoryItemId?: string };
type Distribution = { eventId: string; lineId: string; quantity: number; warehouseId: string | { _id: string; code: string; name: string }; inventoryItemId: string | { _id: string; sku: string; name: string }; inventoryMovementReference: string; occurredAt: string; notes: string };
type AidRequest = { _id: string; requestNumber: string; title: string; description: string; location: { area: string; address: string }; priority: string; status: AidStatus; lines: AidLine[]; distributions: Distribution[]; createdAt: string };
type ListResponse = { data: { items: AidRequest[]; pagination: { total: number }; summary: { total: number; awaitingReview: number; approved: number; fulfilled: number } } };

const statusLabel = (value: string) => value.replace(/_/g, " ");
const allowedCategories = ["food", "water", "medical", "shelter", "hygiene", "other"];

export function AidManagement({ onBack }: { onBack: () => void }) {
  const { session } = useAuth();
  const [items, setItems] = useState<AidRequest[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [summary, setSummary] = useState({ total: 0, awaitingReview: 0, approved: 0, fulfilled: 0 });
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", area: "", address: "", priority: "normal" });
  const [requestLines, setRequestLines] = useState([{ inventoryItemId: "", quantity: "10" }]);
  const [distribution, setDistribution] = useState({ lineId: "", warehouseId: "", inventoryItemId: "", inventoryMovementReference: "", quantity: "1", notes: "" });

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
      const [aid, stock, depots] = await Promise.all([
        api<ListResponse>("/api/aid?limit=100"),
        api<{ data: { items: InventoryItem[] } }>("/api/inventory/items?limit=100"),
        api<{ data: { items: Warehouse[] } }>("/api/inventory/warehouses"),
      ]);
      setItems(aid.data.items); setSummary(aid.data.summary);
      setInventory(stock.data.items.filter(item => allowedCategories.includes(item.category)));
      setWarehouses(depots.data.items.filter(item => item.active));
      setSelectedId(current => aid.data.items.some(item => item._id === current) ? current : aid.data.items[0]?._id ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load aid operations."); }
    finally { setLoading(false); }
  }, [api, session]);

  useEffect(() => { void refresh(); }, [refresh]);

  const selected = items.find(item => item._id === selectedId);
  const distributedFor = (request: AidRequest, line: AidLine) => request.distributions.filter(event => String(event.lineId) === line._id).reduce((sum, event) => sum + event.quantity, 0);
  const lineOptions = useMemo(() => selected?.lines ?? [], [selected]);
  const canApprove = ["owner", "admin", "dispatcher"].includes(session?.organization.role ?? "");

  useEffect(() => {
    if (!selected) { setDistribution(value => ({ ...value, lineId: "", inventoryItemId: "" })); return; }
    const line = selected.lines.find(item => item._id === distribution.lineId) ?? selected.lines[0];
    setDistribution(value => ({ ...value, lineId: line?._id ?? "", inventoryItemId: line?.inventoryItemId ?? value.inventoryItemId }));
  }, [selectedId]);

  const createRequest = async (event: FormEvent) => {
    event.preventDefault();
    if (requestLines.length === 0 || requestLines.some(line => !line.inventoryItemId || !Number.isInteger(Number(line.quantity)) || Number(line.quantity) < 1)) { setError("Select an inventory item and valid quantity for every requested line."); return; }
    const selectedLines = requestLines.map(line => ({ line, item: inventory.find(value => value._id === line.inventoryItemId) }));
    if (selectedLines.some(value => !value.item)) { setError("One or more inventory items are unavailable. Refresh the page and try again."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/aid", { method: "POST", body: JSON.stringify({
        title: form.title, description: form.description, location: { area: form.area, address: form.address }, priority: form.priority,
        lines: selectedLines.map(({ line, item }) => ({ itemName: item!.name, category: item!.category, quantity: Number(line.quantity), unit: item!.unit, inventoryItemId: item!._id })),
      }) });
      setForm({ title: "", description: "", area: "", address: "", priority: "normal" });
      setRequestLines([{ inventoryItemId: "", quantity: "10" }]);
      setNotice("Aid request submitted for review."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit the aid request."); }
    finally { setBusy(false); }
  };

  const transition = async (toStatus: string) => {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/aid/" + selected._id + "/transitions", { method: "POST", body: JSON.stringify({ toStatus, note: "" }) });
      setNotice("Aid request status updated."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update the aid request."); }
    finally { setBusy(false); }
  };

  const recordDistribution = async (event: FormEvent) => {
    event.preventDefault(); if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/aid/" + selected._id + "/distributions", { method: "POST", body: JSON.stringify({
        lineId: distribution.lineId, quantity: Number(distribution.quantity), warehouseId: distribution.warehouseId,
        inventoryItemId: distribution.inventoryItemId, inventoryMovementReference: distribution.inventoryMovementReference,
        notes: distribution.notes,
      }) });
      setDistribution(value => ({ ...value, inventoryMovementReference: "", quantity: "1", notes: "" }));
      setNotice("Distribution recorded and linked to its inventory issue."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record the distribution."); }
    finally { setBusy(false); }
  };

  const availableItems = inventory;
  return <section className="content aid-page">
    <div className="heading"><div><div className="eyebrow"><ClipboardList size={14}/> HUMANITARIAN AID OPERATIONS</div><h1>Aid requests & distribution</h1><p>Intake, review, approval and auditable relief-supply distribution.</p></div><button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button></div>
    <div className="notice"><ShieldAlert/><div><b>Privacy and operational boundary</b><span>Use aggregate organization and location information only. Do not enter beneficiary names, contact details, identity documents or medical records. This is demonstration software, not a live relief dispatch service.</span></div></div>
    {error && <div className="access-alert error" role="alert">{error}</div>}{notice && <div className="access-alert success" role="status">{notice}</div>}
    <div className="inventory-metrics">
      <article><small>TOTAL REQUESTS</small><b>{summary.total}</b></article>
      <article><small>AWAITING REVIEW</small><b>{summary.awaitingReview}</b></article>
      <article><small>APPROVED / IN PROGRESS</small><b>{summary.approved}</b></article>
      <article><small>FULFILLED</small><b>{summary.fulfilled}</b></article>
    </div>
    <form className="access-card inventory-form" onSubmit={createRequest}>
      <div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>Submit an aid request</b><small>One catalog item per request in this first workflow release</small></div></div>
      <div className="incident-form-grid">
        <label>Request title<input required minLength={4} maxLength={160} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Emergency food supply — North District"/></label>
        <label>Area / district<input required minLength={2} maxLength={160} value={form.area} onChange={e => setForm({ ...form, area: e.target.value })} placeholder="North District"/></label>
        <label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>{["low", "normal", "high", "urgent"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Address / location note<input maxLength={240} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Optional non-personal location note"/></label>
      </div>
      <div className="aid-line-editor">
        <div className="aid-line-heading"><b>Requested supply lines</b><button type="button" className="subtle-button" onClick={() => setRequestLines(lines => lines.length < 30 ? [...lines, { inventoryItemId: "", quantity: "1" }] : lines)} disabled={requestLines.length >= 30}>Add item line</button></div>
        {requestLines.map((line, index) => <div className="incident-form-grid aid-line-row" key={index}>
          <label>Catalog item<select required value={line.inventoryItemId} onChange={e => setRequestLines(lines => lines.map((item, i) => i === index ? { ...item, inventoryItemId: e.target.value } : item))}><option value="">Select catalog item</option>{availableItems.map(item => <option key={item._id} value={item._id}>{item.sku} · {item.name} ({item.unit})</option>)}</select></label>
          <label>Quantity requested<input type="number" required min="1" max="1000000" step="1" value={line.quantity} onChange={e => setRequestLines(lines => lines.map((item, i) => i === index ? { ...item, quantity: e.target.value } : item))}/></label>
          {requestLines.length > 1 && <button type="button" className="aid-remove-line" onClick={() => setRequestLines(lines => lines.filter((_, i) => i !== index))}>Remove line</button>}
        </div>)}
      </div>
      <label className="aid-description">Operational context<textarea rows={2} maxLength={2000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Describe the operational need without personal or medical details"/></label>
      <button className="primary-button" type="submit" disabled={busy || availableItems.length === 0}>{busy ? "Saving…" : "Submit aid request"}</button>
      {availableItems.length === 0 && <p className="access-muted">No compatible inventory items found. Add food, water, medical, shelter, hygiene or other items in Inventory first.</p>}
    </form>
    <div className="inventory-layout aid-layout">
      <article className="access-card inventory-list">
        <div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>Aid request register</b><small>{items.length} recent requests</small></div><button className="icon-button" onClick={() => void refresh()} aria-label="Refresh aid requests"><RefreshCw size={15}/></button></div>
        {loading ? <p className="access-muted">Loading requests…</p> : items.length === 0 ? <p className="access-empty">No aid requests have been submitted.</p> : items.map(item => <button key={item._id} className={"inventory-item " + (selectedId === item._id ? "selected" : "")} onClick={() => setSelectedId(item._id)}>
          <span><b>{item.title}</b><small>{item.requestNumber} · {item.location.area}</small></span><strong>{item.priority.toUpperCase()}</strong><em>{statusLabel(item.status)}</em>
        </button>)}
      </article>
      <div className="inventory-detail">
        {selected ? <>
          <article className="access-card inventory-list">
            <div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>{selected.title}</b><small>{selected.requestNumber} · {selected.location.area}</small></div><span className={"aid-status " + selected.status}>{statusLabel(selected.status)}</span></div>
            <div className="aid-facts"><div><small>PRIORITY</small><b>{selected.priority}</b></div><div><small>SUBMITTED</small><b>{new Date(selected.createdAt).toLocaleString()}</b></div></div>
            {selected.description && <p className="aid-description-text">{selected.description}</p>}
            <b className="aid-section-title">Requested supplies</b>
            {selected.lines.map(line => <div className="inventory-row" key={line._id}><div><b>{line.itemName}</b><small>{line.category} · {distributedFor(selected, line)} of {line.quantity} {line.unit} distributed</small></div><span className="inventory-state">{Math.max(0, line.quantity - distributedFor(selected, line))} remaining</span></div>)}
            {["submitted", "under_review", "approved", "partially_fulfilled"].includes(selected.status) && <div className="aid-actions">
              {selected.status === "submitted" && <button onClick={() => void transition("under_review")} disabled={busy}>Start review</button>}
              {selected.status === "under_review" && (canApprove ? <><button onClick={() => void transition("approved")} disabled={busy}>Approve request</button><button className="danger" onClick={() => void transition("rejected")} disabled={busy}>Reject request</button></> : <span className="access-muted">Awaiting an authorized reviewer.</span>)}
              {(selected.status === "submitted" || selected.status === "under_review" || selected.status === "approved" || selected.status === "partially_fulfilled") && <button className="muted" onClick={() => void transition("cancelled")} disabled={busy}>Cancel</button>}
            </div>}
          </article>
          {(selected.status === "approved" || selected.status === "partially_fulfilled") && <form className="access-card inventory-form" onSubmit={recordDistribution}>
            <div className="access-card-title"><div className="access-icon"><PackageCheck size={18}/></div><div><b>Record a supply distribution</b><small>Requires a matching inventory issue movement first</small></div></div>
            <label>Aid line<select required value={distribution.lineId} onChange={e => { const line = lineOptions.find(item => item._id === e.target.value); setDistribution(value => ({ ...value, lineId: e.target.value, inventoryItemId: line?.inventoryItemId ?? "" })); }}>{lineOptions.map(line => <option key={line._id} value={line._id}>{line.itemName} · {Math.max(0, line.quantity - distributedFor(selected, line))} remaining</option>)}</select></label>
            <div className="incident-form-grid">
              <label>Warehouse<select required value={distribution.warehouseId} onChange={e => setDistribution({ ...distribution, warehouseId: e.target.value })}><option value="">Select warehouse</option>{warehouses.map(value => <option key={value._id} value={value._id}>{value.code} · {value.name}</option>)}</select></label>
              <label>Inventory item<select required value={distribution.inventoryItemId} onChange={e => setDistribution({ ...distribution, inventoryItemId: e.target.value })}><option value="">Select item</option>{inventory.map(value => <option key={value._id} value={value._id}>{value.sku} · {value.name}</option>)}</select></label>
              <label>Quantity distributed<input type="number" required min="1" max="1000000" value={distribution.quantity} onChange={e => setDistribution({ ...distribution, quantity: e.target.value })}/></label>
              <label>Inventory issue reference<input required minLength={3} maxLength={80} value={distribution.inventoryMovementReference} onChange={e => setDistribution({ ...distribution, inventoryMovementReference: e.target.value })} placeholder="e.g. AID-REQ-ISSUE-001"/></label>
            </div>
            <label className="aid-description">Distribution notes<input maxLength={300} value={distribution.notes} onChange={e => setDistribution({ ...distribution, notes: e.target.value })} placeholder="Optional dispatch or handover note"/></label>
            <p className="access-muted">First post an Issue movement for this exact item, warehouse and quantity in Inventory, using the same reference. The API verifies that movement before recording distribution.</p>
            <button className="primary-button" type="submit" disabled={busy || !warehouses.length}>Record distribution</button>
          </form>}
          {selected.distributions.length > 0 && <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><PackageCheck size={18}/></div><div><b>Distribution ledger</b><small>Verified against recorded inventory issue movements</small></div></div>
            {[...selected.distributions].reverse().map(event => <div className="inventory-row" key={event.eventId}><div><b>{event.quantity} units · {typeof event.inventoryItemId === "string" ? event.inventoryItemId : event.inventoryItemId.name}</b><small>{typeof event.warehouseId === "string" ? event.warehouseId : event.warehouseId.code} · {event.inventoryMovementReference} · {new Date(event.occurredAt).toLocaleString()}</small></div><span className="inventory-state">Recorded</span></div>)}
          </article>}
        </> : <article className="access-card incident-empty-detail"><ClipboardList size={26}/><b>Select an aid request</b><span>Choose a request from the register to review its workflow and distribution history.</span></article>}
      </div>
    </div>
    <p className="incident-disclaimer">Distribution records are accepted only when a matching stock issue already exists in the same organization’s inventory ledger. The workflow records quantities, warehouse, movement reference and acting membership; it does not capture individual beneficiary identities or confirm physical receipt.</p>
  </section>;
}
