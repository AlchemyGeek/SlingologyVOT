import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { appUserReconnectRequired, callAsAppUser, disconnectAppUser } from "../_shared/appUserConnector.ts";
import { deleteConnectionForUser, getConnectionKeyForUser } from "../_shared/appUserConnections.ts";
import { GOOGLE_DRIVE_SCOPES } from "../_shared/appUserScopes.ts";
import { getUser } from "../_shared/auth.ts";

const GW = "https://connector-gateway.lovable.dev";
const FILE = "slingology-vot-sync.json";
const MAX = 2 * 1024 * 1024;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;

function siteKey(s: Rec) {
  return [s.method ?? "", String(s.location ?? "").trim().toLowerCase(), s.frequency ?? "", Math.round(Number(s.azimuth ?? 0))].join("|");
}
function mergeById(a: Rec[], b: Rec[]) {
  const m = new Map<string, Rec>();
  for (const r of [...a, ...b]) if (r && typeof r.id === "string" && !m.has(r.id)) m.set(r.id, r);
  return [...m.values()];
}
function mergeSites(a: Rec[], b: Rec[]) {
  const seen = new Set<string>();
  return mergeById(a, b).filter((s) => { const k = siteKey(s); if (seen.has(k)) return false; seen.add(k); return true; });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "sign_in_required" }, 401);
    const text = await req.text();
    if (text.length > MAX) return json({ error: "payload_too_large" }, 413);
    const body = text ? JSON.parse(text) : {};
    const action = body.action;
    if (!["status", "sync", "disconnect"].includes(action)) return json({ error: "invalid_action" }, 400);

    const key = await getConnectionKeyForUser(user.id, "google_drive");
    if (!key) return json({ connected: false });

    if (action === "disconnect") {
      try { await disconnectAppUser({ gatewayBaseUrl: GW, connectionAPIKey: key, connectorId: "google_drive" }); } catch (e) { console.error(e); }
      await deleteConnectionForUser(user.id, "google_drive");
      return json({ connected: false });
    }

    const call = (path: string, init?: RequestInit) =>
      callAsAppUser({ gatewayBaseUrl: GW, connectionAPIKey: key, connectorId: "google_drive", path, init, requiredScopes: GOOGLE_DRIVE_SCOPES });

    const fq = encodeURIComponent(`name='SlingologyVOT' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const fl = await call(`/drive/v3/files?q=${fq}&fields=files(id)`);
    if (await appUserReconnectRequired(fl)) return json({ connected: false, reconnectRequired: true });
    if (!fl.ok) { const t = await fl.text(); console.error(fl.status, t); return json({ error: "drive_error", status: fl.status, details: t }, 502); }
    let folderId: string | undefined = (await fl.json()).files?.[0]?.id;
    if (!folderId) {
      const c = await call(`/drive/v3/files?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "SlingologyVOT", mimeType: "application/vnd.google-apps.folder" }) });
      if (!c.ok) { const t = await c.text(); console.error(c.status, t); return json({ error: "drive_error", status: c.status, details: t }, 502); }
      folderId = (await c.json()).id;
    }
    const q = encodeURIComponent(`name='${FILE}' and '${folderId}' in parents and trashed=false`);
    const list = await call(`/drive/v3/files?q=${q}&fields=files(id)`);
    if (!list.ok) { const t = await list.text(); console.error(list.status, t); return json({ error: "drive_error", status: list.status, details: t }, 502); }
    const fileId: string | undefined = (await list.json()).files?.[0]?.id;

    let remote: Rec = { entries: [], sites: [] };
    if (fileId) {
      const r = await call(`/drive/v3/files/${fileId}?alt=media`);
      if (r.ok) { try { remote = await r.json(); } catch { /* corrupt file: overwrite */ } }
      else { const t = await r.text(); console.error(r.status, t); return json({ error: "drive_error", status: r.status, details: t }, 502); }
    }
    if (action === "status") return json({ connected: true, entryCount: (remote.entries ?? []).length, siteCount: (remote.sites ?? []).length });

    const localEntries = Array.isArray(body.entries) ? body.entries : [];
    const localSites = Array.isArray(body.sites) ? body.sites : [];
    const entries = mergeById(Array.isArray(remote.entries) ? remote.entries : [], localEntries);
    const sites = mergeSites(Array.isArray(remote.sites) ? remote.sites : [], localSites);
    const content = JSON.stringify({ schema: "SlingologyVOT", version: 2, updatedAt: new Date().toISOString(), entries, sites });

    const changed = entries.length !== (remote.entries ?? []).length || sites.length !== (remote.sites ?? []).length || !fileId;
    if (changed) {
      let w: Response;
      if (fileId) {
        w = await call(`/upload/drive/v3/files/${fileId}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: content });
      } else {
        const boundary = "votsync" + crypto.randomUUID();
        const mp = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: [folderId] })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
        w = await call(`/upload/drive/v3/files?uploadType=multipart`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body: mp });
      }
      if (!w.ok) { const t = await w.text(); console.error(w.status, t); return json({ error: "drive_error", status: w.status, details: t }, 502); }
    }
    return json({ connected: true, entries, sites, syncedAt: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
