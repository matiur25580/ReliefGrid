import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowLeft, ArrowUpRight, Boxes, Clock3, RefreshCw, ShieldAlert, Siren, Warehouse } from "lucide-react";
import { useAuth } from "../auth/AuthGate";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Incident = {
  incidentNumber: string; title: string; category: string; severity: string; status: string; area: string;
  reportedAt: string; score: number; band: "critical" | "high" | "elevated" | "standard";
  factors: Array<{ key: string; label: string; points: number; explanation: string }>;
};
type Recommendation = { key: string; priority: "high" | "medium" | "low"; title: string; rationale: string; suggestedAction: string };
type IntelligenceData = {
  generatedAt: string;
  methodology: { version: string; note: string };
  coverage: { activeIncidentsScored: number; incidentScoringLimit: number; pendingAidRequestsListed: number; aidListingLimit: number; inventoryItemsChecked: number; inventoryCheckLimit: number; resourcesChecked: number; resourceCheckLimit: number; sheltersChecked: number; shelterCheckLimit: number };
  incidents: { activeTotal: number; byStatus: Record<string, number>; bySeverity: Record<string, number>; prioritized: Incident[] };
  aid: { pendingTotal: number; byStatus: Record<string, number>; pendingByPriority: Record<string, number>; oldestPending: Array<{ requestNumber: string; title: string; priority: string; status: string; location: { area: string }; createdAt: string }> };
  shelters: { total: number; open: number; full: number; capacity: number; occupied: number; utilizationPercent: number };
  resources: { totalQuantity: number; availableQuantity: number; byStatus: Record<string, number> };
  inventory: { catalogItemsChecked: number; lowStockItems: Array<{ sku: string; name: string; category: string; reorderLevel: number }>; lowStockCount: number };
  recommendations: Recommendation[];
};
type Response = { data: IntelligenceData };

export function IntelligenceDashboard({ onBack, onOpenIncidents }: { onBack: () => void; onOpenIncidents: () => void }) {
  const { session } = useAuth();
  const [data, setData] = useState<IntelligenceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async (quiet = false) => {
    if (!session?.accessToken) return;
    quiet ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      const response = await fetch(API_URL + "/api/intelligence/overview", {
        headers: { Authorization: "Bearer " + session.accessToken },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Unable to load operational intelligence.");
      setData((body as Response).data);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load operational intelligence."); }
    finally { setLoading(false); setRefreshing(false); }
  }, [session?.accessToken]);

  useEffect(() => { void refresh(); }, [refresh]);

  const number = (value: number) => new Intl.NumberFormat().format(value);
  const age = (value: string) => {
    const hours = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 3600000));
    return hours < 1 ? "Less than 1h" : hours < 24 ? hours + "h open" : Math.floor(hours / 24) + "d open";
  };

  return <section className="content intelligence-page">
    <div className="heading"><div><div className="eyebrow"><Activity size={14}/> OPERATIONAL INTELLIGENCE · MODEL v1.0.0</div><h1>Prioritization & intelligence</h1><p>Explainable incident triage and operational pressure indicators from your organization records.</p></div><div className="intelligence-actions"><button className="subtle-button" onClick={() => void refresh(true)} disabled={refreshing}><RefreshCw size={14}/>{refreshing ? "Refreshing…" : "Refresh"}</button><button className="subtle-button" onClick={onBack}><ArrowLeft size={15}/> Back</button></div></div>
    <div className="notice"><ShieldAlert/><div><b>Decision-support only</b><span>Scores are deterministic rules over operator-entered records. They are not predictions, verified hazard assessments, medical triage, or dispatch instructions.</span></div></div>
    {error && <div className="access-alert error" role="alert">{error}</div>}
    {loading && !data ? <div className="intelligence-loading">Loading organization intelligence…</div> : data && <>
      <div className="intelligence-meta"><span><Clock3 size={13}/> Generated {new Date(data.generatedAt).toLocaleString()}</span><span>Scoring methodology v{data.methodology.version}</span></div>
      <div className="intelligence-metrics">
        <article><small>ACTIVE INCIDENTS</small><b>{number(data.incidents.activeTotal)}</b><span>{number(data.incidents.bySeverity.critical ?? 0)} critical · {number(data.incidents.bySeverity.high ?? 0)} high</span></article>
        <article><small>PENDING AID REQUESTS</small><b>{number(data.aid.pendingTotal)}</b><span>{number(data.aid.pendingByPriority.urgent ?? 0)} urgent awaiting review</span></article>
        <article><small>SHELTER UTILIZATION</small><b>{data.shelters.utilizationPercent}%</b><span>{number(data.shelters.occupied)} / {number(data.shelters.capacity)} recorded places</span></article>
        <article><small>AVAILABLE RESOURCES</small><b>{number(data.resources.availableQuantity)}</b><span>of {number(data.resources.totalQuantity)} registered units</span></article>
      </div>
      <div className="intelligence-grid">
        <article className="intelligence-card recommendations-card">
          <div className="intelligence-card-heading"><div><b>Recommended operational reviews</b><small>Prioritized from configured thresholds</small></div><AlertTriangle size={17}/></div>
          {data.recommendations.map(item => <div className="recommendation" key={item.key}>
            <div className="recommendation-top"><span className={"recommendation-priority " + item.priority}>{item.priority} priority</span><b>{item.title}</b></div>
            <p>{item.rationale}</p><small>{item.suggestedAction}</small>
          </div>)}
        </article>
        <article className="intelligence-card">
          <div className="intelligence-card-heading"><div><b>Resource & shelter posture</b><small>Operator-maintained capacity records</small></div><Warehouse size={17}/></div>
          <div className="intelligence-bar-label"><span>Available response resources</span><b>{data.resources.totalQuantity ? Math.round(data.resources.availableQuantity / data.resources.totalQuantity * 100) : 0}%</b></div>
          <div className="intelligence-bar"><i style={{ width: (data.resources.totalQuantity ? Math.min(100, data.resources.availableQuantity / data.resources.totalQuantity * 100) : 0) + "%" }}/></div>
          <div className="intelligence-bar-label"><span>Shelter utilization</span><b>{data.shelters.utilizationPercent}%</b></div>
          <div className="intelligence-bar"><i className="shelter-fill" style={{ width: Math.min(100, data.shelters.utilizationPercent) + "%" }}/></div>
          <div className="intelligence-breakdown"><span>Open shelters <b>{data.shelters.open}</b></span><span>Full shelters <b>{data.shelters.full}</b></span><span>Low-stock items <b>{data.inventory.lowStockCount}</b></span></div>
        </article>
      </div>
      <div className="section-row intelligence-section"><div><h2>Explainable incident prioritization</h2><p>Highest scores first · {data.coverage.activeIncidentsScored} active records scored</p></div><button className="subtle-button" onClick={onOpenIncidents}>Open incident register <ArrowUpRight size={14}/></button></div>
      <div className="intelligence-incident-list">
        {data.incidents.prioritized.length === 0 ? <div className="intelligence-empty">No active incidents are recorded in this organization.</div> : data.incidents.prioritized.map(item => <article className="scored-incident" key={item.incidentNumber}>
          <div className="scored-incident-main"><div><b>{item.title}</b><small>{item.incidentNumber} · {item.area} · {item.status.replace(/_/g, " ")}</small></div><span className={"score-band " + item.band}>{item.score}<small>/100</small></span></div>
          <div className="score-track"><i className={item.band} style={{ width: item.score + "%" }}/></div>
          <div className="score-factors">{item.factors.map(factor => <span key={factor.key} title={factor.explanation}>{factor.label} <b>+{factor.points}</b></span>)}</div>
          <div className="scored-incident-foot"><span>{item.severity} · {item.category}</span><span>{age(item.reportedAt)}</span></div>
        </article>)}
      </div>
      <div className="section-row intelligence-section"><div><h2>Inventory attention</h2><p>Catalog items at or below configured reorder level</p></div></div>
      <div className="intelligence-stock-list">
        {data.inventory.lowStockItems.length === 0 ? <div className="intelligence-empty">No low-stock catalog items found in the checked inventory records.</div> : data.inventory.lowStockItems.map(item => <div key={item.sku}><Boxes size={15}/><span><b>{item.name}</b><small>{item.sku} · {item.category}</small></span><em>Reorder ≤ {item.reorderLevel}</em></div>)}
      </div>
      <div className="intelligence-footnote">{data.methodology.note} Coverage: {data.coverage.activeIncidentsScored}/{data.incidents.activeTotal} active incidents scored (maximum {data.coverage.incidentScoringLimit}); inventory checks {data.coverage.inventoryItemsChecked}/{data.coverage.inventoryCheckLimit}; resource records {data.coverage.resourcesChecked}/{data.coverage.resourceCheckLimit}; shelter records {data.coverage.sheltersChecked}/{data.coverage.shelterCheckLimit}. Counts and summary aggregates cover the full organization dataset.</div>
    </>}
  </section>;
}
