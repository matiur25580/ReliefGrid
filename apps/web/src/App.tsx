import { useState } from "react";
import { Activity, AlertTriangle, ArrowUpRight, Boxes, Building2, ChevronDown, Clock3, Crosshair, LayoutDashboard, MapPinned, Radio, ShieldCheck, Siren, Users, Warehouse } from "lucide-react";
import { useAuth } from "./auth/AuthGate";
import { OrganizationAccess } from "./organization/OrganizationAccess";
import { IncidentManagement } from "./incidents/IncidentManagement";
import { GeospatialCommand } from "./geospatial/GeospatialCommand";
import { ResponseCoordination } from "./coordination/ResponseCoordination";
import { InventoryManagement } from "./inventory/InventoryManagement";
import { ShelterManagement } from "./shelters/ShelterManagement";
import { AidManagement } from "./aid/AidManagement";
import { NotificationCenter } from "./notifications/NotificationCenter";
import { IntelligenceDashboard } from "./intelligence/IntelligenceDashboard";
import { OfflineFieldOperations } from "./offline/OfflineFieldOperations";

const metrics = [
  { label: "Active incidents", value: "24", delta: "+6 today", icon: Siren, tone: "red" },
  { label: "Responders deployed", value: "186", delta: "92% available", icon: Users, tone: "blue" },
  { label: "Relief supplies", value: "8,420", delta: "Across 12 hubs", icon: Boxes, tone: "green" },
  { label: "Open aid requests", value: "317", delta: "48 high priority", icon: AlertTriangle, tone: "amber" },
];
const demoIncidents = [
  { id: "INC-2048", title: "River overflow — North District", area: "North District · Sector 04", severity: "Critical", status: "Response active", time: "08:42" },
  { id: "INC-2047", title: "Road access disruption", area: "Central District · Highway 7", severity: "High", status: "Team assigned", time: "08:18" },
  { id: "INC-2046", title: "Community shelter capacity", area: "East District · Ward 12", severity: "Moderate", status: "Under review", time: "07:56" },
];

type View = "overview" | "map" | "incidents" | "organization" | "coordination" | "inventory" | "shelters" | "aid" | "intelligence" | "offline";
export default function App() {
  const { session, logout } = useAuth();
  const [view, setView] = useState<View>("overview");
  const [incidentToOpen, setIncidentToOpen] = useState<string | undefined>();
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Crosshair size={21}/></div><div><strong>ReliefGrid</strong><span>RESPONSE NETWORK</span></div></div>
      <div className="workspace"><Building2 size={17}/><div><b>{session?.organization.name ?? "Organization"}</b><small>{session?.organization.slug ?? "Workspace"}</small></div><ChevronDown size={15}/></div>
      <p className="nav-label">WORKSPACE</p>
      <nav>
        <a href="#overview" className={view === "overview" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("overview"); }}><LayoutDashboard/>Command overview</a>
        <a href="#map" className={view === "map" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("map"); }}><MapPinned/>Geospatial command center</a>
        <a href="#incidents" className={view === "incidents" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("incidents"); }}><Siren/>Incident management</a>
        <a href="#coordination" className={view === "coordination" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("coordination"); }}><Users/>Response teams</a>
        <a href="#inventory" className={view === "inventory" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("inventory"); }}><Warehouse/>Inventory & warehouses</a>
        <a href="#shelters" className={view === "shelters" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("shelters"); }}><Activity/>Shelters & evacuation</a>
        <a href="#aid" className={view === "aid" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("aid"); }}><Boxes/>Humanitarian aid</a>
        <a href="#intelligence" className={view === "intelligence" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("intelligence"); }}><Activity/>Prioritization & intelligence</a>
        <a href="#offline" className={view === "offline" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("offline"); }}><Radio/>Offline field operations</a>
      </nav>
      <p className="nav-label">MANAGEMENT</p>
      <nav><a href="#organization-access" className={view === "organization" ? "active" : ""} onClick={(e) => { e.preventDefault(); setView("organization"); }}><Building2/>Organization & access</a><a href="#audit" onClick={(e) => e.preventDefault()}><ShieldCheck/>Governance & audit</a></nav>
      <div className="sidebar-bottom"><div className="secure"><ShieldCheck/><div><b>Secure workspace</b><small>Access protected</small></div></div><div className="profile"><div className="avatar">{session?.user.name?.slice(0, 2).toUpperCase() ?? "RG"}</div><div><b>{session?.user.name ?? "Team member"}</b><small>{session?.organization.role ?? "Member"}</small></div></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div>Operations <span>/</span> {view === "overview" ? "Command overview" : view === "map" ? "Geospatial command center" : view === "incidents" ? "Incident management" : view === "coordination" ? "Response coordination" : view === "inventory" ? "Inventory & warehouses" : view === "shelters" ? "Shelters & evacuation" : view === "aid" ? "Humanitarian aid" : view === "intelligence" ? "Prioritization & intelligence" : view === "offline" ? "Offline field operations" : "Organization & access"}</div><div className="top-actions"><span className="live"><i/> DEMO WORKSPACE</span><NotificationCenter accessToken={session?.accessToken ?? ""} onNavigate={(resourceType) => setView(resourceType === "incident" ? "incidents" : "aid")}/><button className="logout-button" onClick={logout}>Sign out</button><div className="avatar">{session?.user.name?.slice(0, 2).toUpperCase() ?? "RG"}</div></div></header>
      {view === "map" ? <GeospatialCommand onBack={() => setView("overview")} onOpenIncident={(id) => { setIncidentToOpen(id); setView("incidents"); }}/> : view === "incidents" ? <IncidentManagement initialIncidentId={incidentToOpen} onBack={() => setView("overview")}/> : view === "organization" ? <OrganizationAccess onBack={() => setView("overview")}/> : view === "coordination" ? <ResponseCoordination onBack={() => setView("overview")}/> : view === "inventory" ? <InventoryManagement onBack={() => setView("overview")}/> : view === "shelters" ? <ShelterManagement onBack={() => setView("overview")}/> : view === "aid" ? <AidManagement onBack={() => setView("overview")}/> : view === "intelligence" ? <IntelligenceDashboard onBack={() => setView("overview")} onOpenIncidents={() => setView("incidents")}/> : view === "offline" ? <OfflineFieldOperations onBack={() => setView("overview")}/> : <section className="content">
        <div className="heading"><div><div className="eyebrow"><Radio size={14}/> EMERGENCY OPERATIONS CENTER</div><h1>Command overview</h1><p>Monitor incidents, coordinate response teams, and manage critical resources.</p></div><button className="date-button"><Clock3 size={16}/> Operational snapshot <ChevronDown size={14}/></button></div>
        <div className="notice"><AlertTriangle/><div><b>Demonstration environment</b><span>All dashboard indicators are illustrative and are not connected to live emergency systems.</span></div></div>
        <div className="metric-grid">{metrics.map((m) => <article className="metric" key={m.label}><div className="metric-top"><span>{m.label}</span><div className={"metric-icon " + m.tone}><m.icon size={18}/></div></div><div className="metric-value">{m.value}</div><div className="metric-delta">{m.delta}</div></article>)}</div>
        <div className="section-row"><div><h2>Operational picture</h2><p>Illustrative command-center data · no live feeds</p></div><button className="subtle-button" onClick={() => setView("incidents")}>Manage incidents <ArrowUpRight size={15}/></button></div>
        <div className="operations-grid">
          <article className="map-card"><div className="card-heading"><div><b>Regional incident map</b><small>Illustrative locations and response coverage</small></div><span className="map-live">DEMO</span></div><div className="map-placeholder"><div className="map-grid"/><div className="river"/><div className="district d1">NORTH DISTRICT</div><div className="district d2">CENTRAL DISTRICT</div><div className="district d3">EAST DISTRICT</div><div className="pin pin1"><Siren size={14}/></div><div className="pin pin2"><Users size={14}/></div><div className="pin pin3"><AlertTriangle size={14}/></div><div className="map-legend"><span>● Critical</span><span>● Response team</span><span>● High priority</span></div><div className="map-attribution">GIS INTEGRATION PLANNED</div></div></article>
          <article className="readiness-card"><div className="card-heading"><div><b>Response readiness</b><small>Illustrative resource posture</small></div></div><div className="readiness-score"><div><strong>86<span>%</span></strong><small>Overall readiness</small></div><div className="ring"><span>86%</span></div></div>{[["Responder availability", "92%"], ["Supply readiness", "78%"], ["Shelter capacity", "88%"]].map(([label, value]) => <div className="readiness-line" key={label}><span>{label}</span><b>{value}</b><div><i style={{ width: value }}/></div></div>)}<div className="readiness-foot"><ShieldCheck size={14}/> Illustrative operational indicators</div></article>
        </div>
        <div className="section-row incident-title"><div><h2>Priority incidents</h2><p>Sample records for interface demonstration</p></div><button className="subtle-button" onClick={() => setView("incidents")}>Open incident register <ArrowUpRight size={15}/></button></div>
        <article className="table-card"><div className="table-head"><span>INCIDENT</span><span>SEVERITY</span><span>STATUS</span><span>REPORTED</span></div>{demoIncidents.map((item) => <div className="table-row" key={item.id}><div><b>{item.title}</b><small>{item.id} · {item.area}</small></div><span className={"severity " + item.severity.toLowerCase()}>{item.severity}</span><span className="status">{item.status}</span><time>{item.time}</time></div>)}</article>
        <footer>RELIEFGRID · MILESTONE 04 INCIDENT LIFECYCLE · DEMONSTRATION SOFTWARE — NOT A LIVE EMERGENCY SERVICE</footer>
      </section>}
    </main>
  </div>;
}
