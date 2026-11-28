import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, Compass, Crosshair, MapPin, RefreshCw, Search } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Status = "reported" | "triaged" | "assigned" | "in_progress" | "resolved" | "closed" | "cancelled";
type Severity = "low" | "moderate" | "high" | "critical";
type Incident = {
  _id: string;
  incidentNumber: string;
  title: string;
  category: string;
  severity: Severity;
  status: Status;
  location: { area: string; address?: string; latitude?: number; longitude?: number };
  createdAt: string;
};
type Result = { data: { items: Incident[]; pagination: { total: number } } };
const severityColor: Record<Severity, string> = { critical: "#ff687b", high: "#f5a45d", moderate: "#e9ce75", low: "#69c9b2" };
const statusLabel = (value: string) => value.replace(/_/g, " ");
const hasCoordinates = (item: Incident) => Number.isFinite(item.location.latitude) && Number.isFinite(item.location.longitude);

async function loadIncidents(token: string): Promise<Incident[]> {
  const response = await fetch(API_URL + "/api/incidents?limit=100&page=1", {
    headers: { Authorization: "Bearer " + token },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? "Unable to load incident locations.");
  return (body as Result).data.items;
}

export function GeospatialCommand({ onBack, onOpenIncident }: { onBack: () => void; onOpenIncident: (incidentId: string) => void }) {
  const { session } = useAuth();
  const [items, setItems] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const records = await loadIncidents(session.accessToken);
      setItems(records);
      setSelectedId((current) => records.some((item) => item._id === current) ? current : records[0]?._id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load incident locations.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filtered = useMemo(() => items.filter((item) =>
    (!severity || item.severity === severity) &&
    (!status || item.status === status) &&
    (!search.trim() || (item.incidentNumber + " " + item.title + " " + item.location.area).toLowerCase().includes(search.trim().toLowerCase()))
  ), [items, severity, status, search]);
  const plotted = useMemo(() => filtered.filter(hasCoordinates), [filtered]);
  const selected = filtered.find((item) => item._id === selectedId) ?? plotted[0] ?? filtered[0] ?? null;

  const bounds = useMemo(() => {
    if (!plotted.length) return null;
    const lats = plotted.map((item) => item.location.latitude as number);
    const lngs = plotted.map((item) => item.location.longitude as number);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const latPad = Math.max((maxLat - minLat) * 0.14, 0.01);
    const lngPad = Math.max((maxLng - minLng) * 0.14, 0.01);
    return { minLat: minLat - latPad, maxLat: maxLat + latPad, minLng: minLng - lngPad, maxLng: maxLng + lngPad };
  }, [plotted]);

  const position = (item: Incident) => {
    if (!bounds) return { x: 450, y: 270 };
    const x = 64 + (((item.location.longitude as number) - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 772;
    const y = 54 + (1 - (((item.location.latitude as number) - bounds.minLat) / (bounds.maxLat - bounds.minLat))) * 432;
    return { x, y };
  };

  return <section className="content geo-page">
    <div className="heading">
      <div><div className="eyebrow"><Compass size={14}/> GEOSPATIAL OPERATIONS · TENANT SCOPED</div><h1>Geospatial command center</h1><p>Explore reported incident coordinates, geographic clusters and operational status.</p></div>
      <button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back to overview</button>
    </div>
    <div className="notice geo-notice"><MapPin/><div><b>Coordinate-based demonstration</b><span>This view plots coordinates entered in incident reports. It is not a live GIS basemap, verified location feed, routing engine or emergency dispatch system.</span></div></div>
    <div className="geo-toolbar">
      <label className="incident-search"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search incident, title or area"/></label>
      <select aria-label="Filter by severity" value={severity} onChange={(event) => setSeverity(event.target.value)}><option value="">All severities</option>{["critical", "high", "moderate", "low"].map((value) => <option key={value} value={value}>{value}</option>)}</select>
      <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{["reported", "triaged", "assigned", "in_progress", "resolved", "closed", "cancelled"].map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select>
      <button className="icon-button" onClick={() => void refresh()} aria-label="Refresh map data"><RefreshCw size={15}/></button>
    </div>
    {error && <div className="access-alert error" role="alert">{error}</div>}
    <div className="geo-metrics">
      <article><small>RECORDS LOADED</small><b>{filtered.length}</b></article>
      <article><small>WITH COORDINATES</small><b>{plotted.length}</b></article>
      <article><small>WITHOUT COORDINATES</small><b>{filtered.length - plotted.length}</b></article>
      <article><small>CRITICAL ON MAP</small><b>{plotted.filter((item) => item.severity === "critical").length}</b></article>
    </div>
    <div className="geo-layout">
      <article className="access-card geo-map-card">
        <div className="access-card-title"><div className="access-icon"><Crosshair size={18}/></div><div><b>Incident coordinate plot</b><small>Relative latitude / longitude · latest 100 incidents</small></div><span className="geo-map-tag">DEMO MAP</span></div>
        <div className="geo-map-canvas">
          <svg viewBox="0 0 900 540" role="img" aria-label="Coordinate plot of filtered incidents">
            <defs><pattern id="geo-grid" width="45" height="45" patternUnits="userSpaceOnUse"><path d="M 45 0 L 0 0 0 45" fill="none" stroke="#294158" strokeWidth="1" strokeDasharray="3 5"/></pattern><radialGradient id="geo-glow"><stop offset="0%" stopColor="#35b7a7" stopOpacity=".18"/><stop offset="100%" stopColor="#35b7a7" stopOpacity="0"/></radialGradient></defs>
            <rect width="900" height="540" fill="#0b1726"/><rect width="900" height="540" fill="url(#geo-grid)"/>
            <ellipse cx="450" cy="270" rx="370" ry="210" fill="url(#geo-glow)"/>
            <path d="M40 410 C170 360 190 280 330 305 S520 420 650 300 790 200 860 120" fill="none" stroke="#2c7180" strokeWidth="2" strokeDasharray="7 9" opacity=".55"/>
            <path d="M70 110 L830 430 M100 460 L760 80" stroke="#233c51" strokeWidth="1" opacity=".45"/>
            {bounds && <g fill="#728ba2" fontSize="10" fontFamily="monospace"><text x="18" y="26">N ↑</text><text x="18" y="526">LAT {bounds.minLat.toFixed(3)}°</text><text x="760" y="526">LNG {bounds.maxLng.toFixed(3)}°</text></g>}
            {plotted.map((item) => { const point = position(item); const active = selected?._id === item._id; return <g key={item._id} transform={"translate(" + point.x + " " + point.y + ")"} onClick={() => setSelectedId(item._id)} style={{ cursor: "pointer" }}><circle r={active ? 22 : 16} fill={severityColor[item.severity]} opacity=".13"/><circle r={active ? 10 : 7} fill={severityColor[item.severity]} stroke={active ? "#ffffff" : "#0b1726"} strokeWidth={active ? 3 : 2}/><circle r="2.5" fill="#07111d"/><title>{item.incidentNumber} · {item.title}</title></g>; })}
            {!plotted.length && <text x="450" y="265" textAnchor="middle" fill="#8da3b8" fontSize="15">{loading ? "Loading coordinate records…" : "No incidents with coordinates match these filters"}</text>}
          </svg>
          <div className="geo-map-legend">{Object.entries(severityColor).map(([key, color]) => <span key={key}><i style={{ background: color }}/>{key}</span>)}</div>
          <div className="geo-map-foot">SCHEMATIC COORDINATE PLOT · NOT A NAVIGATION MAP</div>
        </div>
        <p className="incident-disclaimer">Points are positioned from latitude and longitude stored on incident records. The plot does not represent roads, boundaries, terrain, travel distance or verified geographic features.</p>
      </article>
      <aside className="access-card geo-list-card">
        <div className="access-card-title"><div className="access-icon"><Activity size={18}/></div><div><b>Mapped incidents</b><small>{plotted.length} coordinate records</small></div></div>
        {loading ? <p className="access-muted">Loading incidents…</p> : !filtered.length ? <p className="access-empty">No incidents match the selected filters.</p> : <div className="geo-incident-list">{filtered.map((item) => <button key={item._id} className={"geo-incident " + (selected?._id === item._id ? "selected" : "")} onClick={() => setSelectedId(item._id)}><i style={{ background: severityColor[item.severity] }}/><span><b>{item.incidentNumber} · {item.title}</b><small>{item.location.area} · {statusLabel(item.status)}</small><small>{hasCoordinates(item) ? item.location.latitude?.toFixed(4) + "°, " + item.location.longitude?.toFixed(4) + "°" : "Coordinates not recorded"}</small></span></button>)}</div>}
        {selected && <div className="geo-selected"><small>SELECTED INCIDENT</small><b>{selected.title}</b><span>{selected.location.area} · {selected.severity}</span><button className="subtle-button" onClick={() => onOpenIncident(selected._id)}>Open incident record</button></div>}
      </aside>
    </div>
    <p className="incident-disclaimer">ReliefGrid is demonstration software and must not be used for real emergency coordination. Location accuracy depends entirely on information entered by the reporting user.</p>
  </section>;
}
