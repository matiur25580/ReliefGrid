import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, ChevronRight, Inbox, RefreshCw, Settings2, X } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type ResourceType = "incident" | "aid_request";
type NotificationItem = {
  _id: string;
  type: string;
  category: "incidents" | "aid";
  title: string;
  message: string;
  resourceType: ResourceType;
  resourceId: string;
  readAt: string | null;
  createdAt: string;
};
type Preferences = { inApp: boolean; incidents: boolean; aid: boolean };
type InboxResponse = { data: { items: NotificationItem[]; unreadCount: number } };

export function NotificationCenter({ accessToken, onNavigate }: { accessToken: string; onNavigate: (resourceType: ResourceType) => void }) {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState<Preferences>({ inApp: true, incidents: true, aid: true });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(API_URL + path, {
      ...init,
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json", ...init.headers },
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body?.error?.message ?? "Notification request failed.");
    return body as T;
  }, [accessToken]);

  const refresh = useCallback(async (showLoading = false) => {
    if (!accessToken) return;
    if (showLoading) setLoading(true);
    try {
      const result = await request<InboxResponse>("/api/notifications?limit=30");
      setItems(result.data.items);
      setUnreadCount(result.data.unreadCount);
      setError("");
    } catch (e) {
      if (showLoading) setError(e instanceof Error ? e.message : "Unable to load notifications.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [accessToken, request]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => { void refresh(); }, 15000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (!open || !settingsOpen) return;
    let active = true;
    request<{ data: { preferences: Preferences } }>("/api/notifications/preferences")
      .then(result => { if (active) setPreferences(result.data.preferences); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Unable to load preferences."); });
    return () => { active = false; };
  }, [open, settingsOpen, request]);

  const markRead = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        await request("/api/notifications/" + item._id + "/read", { method: "PATCH" });
        setItems(current => current.map(value => value._id === item._id ? { ...value, readAt: new Date().toISOString() } : value));
        setUnreadCount(value => Math.max(0, value - 1));
      } catch (e) { setError(e instanceof Error ? e.message : "Unable to mark notification as read."); return; }
    }
    setOpen(false);
    onNavigate(item.resourceType);
  };

  const markAllRead = async () => {
    setSaving(true); setError("");
    try {
      await request("/api/notifications/read-all", { method: "POST" });
      const now = new Date().toISOString();
      setItems(current => current.map(item => ({ ...item, readAt: item.readAt ?? now })));
      setUnreadCount(0);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update notifications."); }
    finally { setSaving(false); }
  };

  const updatePreference = async (key: keyof Preferences, value: boolean) => {
    const next = { ...preferences, [key]: value };
    setPreferences(next); setSaving(true); setError("");
    try {
      const result = await request<{ data: { preferences: Preferences } }>("/api/notifications/preferences", { method: "PATCH", body: JSON.stringify(next) });
      setPreferences(result.data.preferences);
    } catch (e) {
      setPreferences(preferences);
      setError(e instanceof Error ? e.message : "Unable to save preferences.");
    } finally { setSaving(false); }
  };

  return <div className="notification-center">
    <button className={"notification-trigger " + (open ? "active" : "")} aria-label={"Notifications" + (unreadCount ? ", " + unreadCount + " unread" : "")} aria-expanded={open} onClick={() => { setOpen(value => !value); setSettingsOpen(false); if (!open) void refresh(true); }}>
      <Bell size={18}/>{unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
    </button>
    {open && <>
      <button className="notification-dismiss" aria-label="Close notifications" onClick={() => setOpen(false)}/>
      <section className="notification-popover" aria-label="Team notifications">
        <header className="notification-heading">
          <div><b>{settingsOpen ? "Notification preferences" : "Team activity"}</b><small>{settingsOpen ? "Choose which updates appear in your inbox" : unreadCount + " unread · refreshes every 15 seconds"}</small></div>
          <button className="notification-icon-button" aria-label="Close panel" onClick={() => setOpen(false)}><X size={16}/></button>
        </header>
        {error && <div className="notification-error" role="alert">{error}</div>}
        {settingsOpen ? <div className="notification-preferences">
          <label><span><b>In-app notifications</b><small>Master switch for this workspace inbox</small></span><input type="checkbox" checked={preferences.inApp} disabled={saving} onChange={e => void updatePreference("inApp", e.target.checked)}/></label>
          <label><span><b>Incident updates</b><small>New incidents, assignments and status changes</small></span><input type="checkbox" checked={preferences.incidents} disabled={saving || !preferences.inApp} onChange={e => void updatePreference("incidents", e.target.checked)}/></label>
          <label><span><b>Humanitarian aid updates</b><small>New requests, reviews and distributions</small></span><input type="checkbox" checked={preferences.aid} disabled={saving || !preferences.inApp} onChange={e => void updatePreference("aid", e.target.checked)}/></label>
          <p>Preferences apply to future in-app updates for this organization membership. Email and push delivery are not configured.</p>
          <button className="notification-back" onClick={() => setSettingsOpen(false)}>Back to activity</button>
        </div> : <>
          <div className="notification-toolbar">
            <button onClick={() => void refresh(true)} disabled={loading}><RefreshCw size={13}/> Refresh</button>
            <button onClick={() => void markAllRead()} disabled={saving || unreadCount === 0}><CheckCheck size={13}/> Mark all read</button>
            <button onClick={() => setSettingsOpen(true)}><Settings2 size={13}/> Preferences</button>
          </div>
          <div className="notification-list">
            {loading && items.length === 0 ? <div className="notification-empty">Loading team activity…</div> : items.length === 0 ? <div className="notification-empty"><Inbox size={25}/><b>You're all caught up</b><span>New incident and aid workflow updates will appear here.</span></div> : items.map(item => <button key={item._id} className={"notification-item " + (item.readAt ? "" : "unread")} onClick={() => void markRead(item)}>
              <i className={"notification-dot " + (item.category === "incidents" ? "incident" : "aid")}/>
              <span className="notification-copy"><b>{item.title}</b><small>{item.message}</small><time>{new Date(item.createdAt).toLocaleString()}</time></span>
              <ChevronRight size={15}/>
            </button>)}
          </div>
          <footer className="notification-footer">Organization-scoped · In-app only · No live emergency dispatch</footer>
        </>}
      </section>
    </>}
  </div>;
}
