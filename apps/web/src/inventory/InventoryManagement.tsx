import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Boxes, ClipboardList, RefreshCw, ShieldAlert, Warehouse } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type WarehouseRecord = { _id: string; code: string; name: string; type: string; address: string; active: boolean };
type InventoryRecord = { _id: string; sku: string; name: string; category: string; unit: string; reorderLevel: number; totalQuantity: number; lowStock: boolean; balances: Record<string, number> };
type Movement = { _id: string; type: string; quantity: number; fromWarehouseId?: string | null; toWarehouseId?: string | null; reference?: string; notes?: string; occurredAt: string };
type List<T> = { data: { items: T[] } };
const categories = ["food", "water", "medical", "shelter", "hygiene", "fuel", "equipment", "other"];
const warehouseTypes = ["central", "regional", "field", "shelter", "other"];

export function InventoryManagement({ onBack }: { onBack: () => void }) {
  const { session } = useAuth();
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [items, setItems] = useState<InventoryRecord[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [tab, setTab] = useState<"stock" | "warehouses" | "items">("stock");
  const [selectedItem, setSelectedItem] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [warehouse, setWarehouse] = useState({ code: "", name: "", type: "regional", address: "" });
  const [item, setItem] = useState({ sku: "", name: "", category: "food", unit: "units", reorderLevel: "0" });
  const [movement, setMovement] = useState({ type: "receipt", quantity: "1", fromWarehouseId: "", toWarehouseId: "", warehouseId: "", reference: "", notes: "" });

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
      const [w, i] = await Promise.all([api<List<WarehouseRecord>>("/api/inventory/warehouses"), api<{ data: { items: InventoryRecord[] } }>("/api/inventory/items?limit=100")]);
      setWarehouses(w.data.items); setItems(i.data.items);
      setSelectedItem(current => current || i.data.items[0]?._id || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load inventory records."); }
    finally { setLoading(false); }
  }, [api, session]);

  const loadMovements = useCallback(async (id: string) => {
    if (!id) { setMovements([]); return; }
    try { const result = await api<{ data: { movements: Movement[] } }>("/api/inventory/items/" + id + "/movements"); setMovements(result.data.movements); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load stock history."); }
  }, [api]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { void loadMovements(selectedItem); }, [loadMovements, selectedItem]);

  const submit = async (event: React.FormEvent, path: string, payload: unknown, reset: () => void, label: string) => {
    event.preventDefault(); setError(""); setNotice("");
    try { await api(path, { method: "POST", body: JSON.stringify(payload) }); reset(); setNotice(label); await refresh(); if (selectedItem) await loadMovements(selectedItem); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to save inventory record."); }
  };

  const submitMovement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedItem) { setError("Select an inventory item first."); return; }
    const type = movement.type;
    const payload: Record<string, unknown> = { type, quantity: Number(movement.quantity), reference: movement.reference, notes: movement.notes };
    if (type === "receipt") payload.toWarehouseId = movement.toWarehouseId;
    if (type === "issue") payload.fromWarehouseId = movement.fromWarehouseId;
    if (type === "adjustment") payload.warehouseId = movement.warehouseId;
    if (type === "transfer") { payload.fromWarehouseId = movement.fromWarehouseId; payload.toWarehouseId = movement.toWarehouseId; }
    await submit(event, "/api/inventory/items/" + selectedItem + "/movements", payload, () => setMovement({ ...movement, quantity: "1", reference: "", notes: "" }), "Stock movement posted and recorded.");
    await refresh();
  };

  const filtered = items.filter(record => (record.sku + " " + record.name).toLowerCase().includes(search.toLowerCase()));
  const warehouseName = (id?: string | null) => warehouses.find(w => w._id === id)?.name ?? "—";
  const selectedRecord = items.find(record => record._id === selectedItem);

  return <section className="content inventory-page">
    <div className="heading"><div><div className="eyebrow"><Boxes size={14}/> SUPPLY OPERATIONS · TENANT SCOPED</div><h1>Inventory & warehouse operations</h1><p>Track stock balances, controlled movements and replenishment thresholds.</p></div><button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button></div>
    <div className="notice"><ShieldAlert/><div><b>Operator-maintained inventory ledger</b><span>Counts are entered by workspace members and are not verified physical stock or connected to procurement systems.</span></div></div>
    {error && <div className="access-alert error" role="alert">{error}</div>}{notice && <div className="access-alert success" role="status">{notice}</div>}
    <div className="inventory-metrics">
      <article><small>WAREHOUSES</small><b>{warehouses.length}</b></article>
      <article><small>SKU RECORDS</small><b>{items.length}</b></article>
      <article><small>LOW-STOCK ITEMS</small><b>{items.filter(i => i.lowStock).length}</b></article>
      <article><small>UNITS ON LEDGER</small><b>{items.reduce((sum, i) => sum + i.totalQuantity, 0).toLocaleString()}</b></article>
    </div>
    <div className="geo-toolbar inventory-tabs">
      <button className="subtle-button" onClick={() => setTab("stock")}><ClipboardList size={14}/> Stock ledger</button>
      <button className="subtle-button" onClick={() => setTab("warehouses")}><Warehouse size={14}/> Warehouses ({warehouses.length})</button>
      <button className="subtle-button" onClick={() => setTab("items")}><Boxes size={14}/> Catalog ({items.length})</button>
      <button className="icon-button" onClick={() => void refresh()} aria-label="Refresh inventory"><RefreshCw size={15}/></button>
    </div>

    {tab === "warehouses" ? <>
      <form className="access-card inventory-form" onSubmit={e => void submit(e, "/api/inventory/warehouses", warehouse, () => setWarehouse({ code: "", name: "", type: "regional", address: "" }), "Warehouse registered.")}>
        <div className="access-card-title"><div className="access-icon"><Warehouse size={18}/></div><div><b>Register warehouse / hub</b><small>Unique location code within this organization</small></div></div>
        <div className="incident-form-grid">
          <label>Warehouse code<input required minLength={3} maxLength={24} value={warehouse.code} onChange={e => setWarehouse({ ...warehouse, code: e.target.value.toUpperCase() })} placeholder="HUB-NORTH-01"/></label>
          <label>Name<input required minLength={2} value={warehouse.name} onChange={e => setWarehouse({ ...warehouse, name: e.target.value })} placeholder="North regional hub"/></label>
          <label>Type<select value={warehouse.type} onChange={e => setWarehouse({ ...warehouse, type: e.target.value })}>{warehouseTypes.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>Address / area<input value={warehouse.address} onChange={e => setWarehouse({ ...warehouse, address: e.target.value })} placeholder="North District"/></label>
        </div><button className="primary-button" type="submit">Create warehouse</button>
      </form>
      <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Warehouse size={18}/></div><div><b>Warehouse directory</b><small>Organization-scoped storage locations</small></div></div>
        {loading ? <p className="access-muted">Loading warehouses…</p> : warehouses.length === 0 ? <p className="access-empty">No warehouses registered.</p> : warehouses.map(w => <div className="inventory-row" key={w._id}><div><b>{w.name}</b><small>{w.code} · {w.type} · {w.address || "Address not set"}</small></div><span className="inventory-state">{w.active ? "Active" : "Inactive"}</span></div>)}
      </article>
    </> : tab === "items" ? <>
      <form className="access-card inventory-form" onSubmit={e => void submit(e, "/api/inventory/items", { ...item, reorderLevel: Number(item.reorderLevel) }, () => setItem({ sku: "", name: "", category: "food", unit: "units", reorderLevel: "0" }), "Inventory SKU registered.")}>
        <div className="access-card-title"><div className="access-icon"><Boxes size={18}/></div><div><b>Create inventory item</b><small>One SKU can hold balances across multiple warehouses</small></div></div>
        <div className="incident-form-grid">
          <label>SKU<input required minLength={3} maxLength={32} value={item.sku} onChange={e => setItem({ ...item, sku: e.target.value.toUpperCase() })} placeholder="WATER-20L"/></label>
          <label>Item name<input required value={item.name} onChange={e => setItem({ ...item, name: e.target.value })} placeholder="Drinking water container"/></label>
          <label>Category<select value={item.category} onChange={e => setItem({ ...item, category: e.target.value })}>{categories.map(v => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>Unit<input required value={item.unit} onChange={e => setItem({ ...item, unit: e.target.value })} placeholder="bottles, kits, boxes"/></label>
          <label>Low-stock threshold<input type="number" min="0" max="10000000" value={item.reorderLevel} onChange={e => setItem({ ...item, reorderLevel: e.target.value })}/></label>
        </div><button className="primary-button" type="submit">Create SKU</button>
      </form>
      <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Boxes size={18}/></div><div><b>Inventory catalog</b><small>Unique organization-scoped SKUs</small></div></div>
        {items.map(i => <div className="inventory-row" key={i._id}><div><b>{i.name}</b><small>{i.sku} · {i.category} · reorder at {i.reorderLevel} {i.unit}</small></div><span className={i.lowStock ? "inventory-state low" : "inventory-state"}>{i.totalQuantity} {i.unit}</span></div>)}
      </article>
    </> : <>
      <div className="inventory-toolbar"><label className="incident-search"><input aria-label="Search inventory" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search SKU or item name"/></label><span>{filtered.length} items</span></div>
      <div className="inventory-layout">
        <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Boxes size={18}/></div><div><b>Stock position</b><small>Consolidated ledger quantities</small></div></div>
          {loading ? <p className="access-muted">Loading stock…</p> : filtered.length === 0 ? <p className="access-empty">No matching inventory items.</p> : filtered.map(i => <button className={"inventory-item " + (selectedItem === i._id ? "selected" : "")} key={i._id} onClick={() => setSelectedItem(i._id)}><span><b>{i.name}</b><small>{i.sku} · {i.category}</small></span><strong className={i.lowStock ? "low" : ""}>{i.totalQuantity} {i.unit}</strong><em>{i.lowStock ? "LOW STOCK" : "IN RANGE"}</em></button>)}
        </article>
        <div className="inventory-detail">
          <form className="access-card inventory-form" onSubmit={e => void submitMovement(e)}>
            <div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>Post stock movement</b><small>Each successful movement is appended to the item ledger</small></div></div>
            <div className="incident-form-grid">
              <label className="incident-wide">Inventory item<select required value={selectedItem} onChange={e => setSelectedItem(e.target.value)}><option value="">Select SKU</option>{items.map(i => <option key={i._id} value={i._id}>{i.sku} · {i.name}</option>)}</select></label>
              <label>Movement type<select value={movement.type} onChange={e => setMovement({ ...movement, type: e.target.value })}><option value="receipt">Stock receipt</option><option value="issue">Stock issue</option><option value="transfer">Warehouse transfer</option><option value="adjustment">Stock adjustment (+ / −)</option></select></label>
              <label>{movement.type === "adjustment" ? "Signed adjustment" : "Quantity"}<input type="number" required min={movement.type === "adjustment" ? -1000000 : 1} max="1000000" step="1" value={movement.quantity} onChange={e => setMovement({ ...movement, quantity: e.target.value })}/></label>
              {(movement.type === "issue" || movement.type === "transfer") && <label>Source warehouse<select required value={movement.fromWarehouseId} onChange={e => setMovement({ ...movement, fromWarehouseId: e.target.value })}><option value="">Select source</option>{warehouses.map(w => <option key={w._id} value={w._id}>{w.code} · {w.name}</option>)}</select></label>}
              {(movement.type === "receipt" || movement.type === "transfer") && <label>Destination warehouse<select required value={movement.toWarehouseId} onChange={e => setMovement({ ...movement, toWarehouseId: e.target.value })}><option value="">Select destination</option>{warehouses.map(w => <option key={w._id} value={w._id}>{w.code} · {w.name}</option>)}</select></label>}
              {movement.type === "adjustment" && <label>Warehouse<select required value={movement.warehouseId} onChange={e => setMovement({ ...movement, warehouseId: e.target.value })}><option value="">Select warehouse</option>{warehouses.map(w => <option key={w._id} value={w._id}>{w.code} · {w.name}</option>)}</select></label>}
              <label>Reference<input maxLength={80} value={movement.reference} onChange={e => setMovement({ ...movement, reference: e.target.value })} placeholder="Delivery / count reference"/></label>
              <label className="incident-wide">Notes<input maxLength={500} value={movement.notes} onChange={e => setMovement({ ...movement, notes: e.target.value })} placeholder="Optional movement context"/></label>
            </div><button className="primary-button" type="submit" disabled={!selectedItem || warehouses.length === 0}>Post movement</button>
          </form>
          <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><Warehouse size={18}/></div><div><b>Warehouse balances</b><small>{selectedRecord?.sku ?? "Select a SKU"} · current recorded quantity by location</small></div></div>
            {!selectedRecord || Object.keys(selectedRecord.balances ?? {}).length === 0 ? <p className="access-empty">No stock is recorded at any warehouse.</p> : Object.entries(selectedRecord.balances).map(([warehouseId, quantity]) => <div className="inventory-row" key={warehouseId}><div><b>{warehouseName(warehouseId)}</b><small>Recorded on-hand balance</small></div><span className="inventory-state">{quantity} {selectedRecord.unit}</span></div>)}
          </article>
          <article className="access-card inventory-list"><div className="access-card-title"><div className="access-icon"><ClipboardList size={18}/></div><div><b>Movement history</b><small>Append-only transaction records for selected SKU</small></div></div>
            {movements.length === 0 ? <p className="access-empty">No stock movements recorded for this item.</p> : movements.map(m => <div className="inventory-row" key={m._id}><div><b>{m.type.replace("_", " ")} · {m.quantity > 0 ? "+" : ""}{m.quantity}</b><small>{m.type === "receipt" ? "To " + warehouseName(m.toWarehouseId) : m.type === "issue" ? "From " + warehouseName(m.fromWarehouseId) : m.type === "transfer" ? warehouseName(m.fromWarehouseId) + " → " + warehouseName(m.toWarehouseId) : "At " + warehouseName(m.fromWarehouseId)} · {m.reference || "No reference"}</small></div><time>{new Date(m.occurredAt).toLocaleString()}</time></div>)}
          </article>
        </div>
      </div>
    </>}
    <p className="incident-disclaimer">Stock updates and their ledger event are written together to one inventory document. The ledger reflects operator-entered data only; no procurement, supplier, delivery, or physical-count integration is configured.</p>
  </section>;
}
