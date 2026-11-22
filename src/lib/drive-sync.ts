import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getEntries, getSites, mergeEntries, mergeSites, type VotEntry, type VotSite } from "./vot-storage";

async function errorDetails(e: unknown): Promise<string> {
  const ctx = (e as { context?: Response })?.context;
  if (ctx && typeof ctx.text === "function") {
    try {
      const t = await ctx.text();
      try { const j = JSON.parse(t); return j.details ? `${j.error}: ${j.details}` : j.error ?? t; } catch { return t; }
    } catch { /* fall through */ }
  }
  return e instanceof Error ? e.message : String(e);
}

export type DriveState = {
  connected: boolean | null; // null = unknown
  reconnectRequired?: boolean;
  syncing: boolean;
  lastSyncedAt?: string;
  error?: string;
};

const LAST_KEY = "vot.driveLastSync";
let state: DriveState = { connected: null, syncing: false, lastSyncedAt: localStorage.getItem(LAST_KEY) ?? undefined };
const listeners = new Set<() => void>();
function set(p: Partial<DriveState>) {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

export function useDriveState(): DriveState {
  const [, f] = useState(0);
  useEffect(() => {
    const l = () => f((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}

export function useSession(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, sess) => setS(sess));
    supabase.auth.getSession().then(({ data }) => setS(data.session));
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}

let inFlight: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    if (!navigator.onLine) return;
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return;
    set({ syncing: true, error: undefined });
    try {
      const { data, error } = await supabase.functions.invoke("drive-sync", {
        body: { action: "sync", entries: getEntries(), sites: getSites() },
      });
      if (error) throw error;
      if (!data?.connected) {
        set({ connected: false, reconnectRequired: !!data?.reconnectRequired });
        return;
      }
      mergeEntries((data.entries ?? []) as VotEntry[]);
      mergeSites((data.sites ?? []) as VotSite[]);
      localStorage.setItem(LAST_KEY, data.syncedAt);
      set({ connected: true, reconnectRequired: false, lastSyncedAt: data.syncedAt });
    } catch (e) {
      console.error("drive sync failed", e);
      set({ error: `Sync failed (${await errorDetails(e)}). Will retry automatically.` });
    } finally {
      set({ syncing: false });
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function waitForPopup(popup: Window): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const cleanup = () => {
      window.removeEventListener("message", onMsg);
      clearInterval(poll);
    };
    const onMsg = (ev: MessageEvent) => {
      const t = ev.data?.type;
      if (ev.origin !== window.location.origin || ev.source !== popup || ev.data?.connectorId !== "google_drive") return;
      if (t !== "appUserConnectorOAuthCode" && t !== "appUserConnectorOAuthFailed") return;
      cleanup();
      if (t === "appUserConnectorOAuthCode" && typeof ev.data?.code === "string") resolve(ev.data.code);
      else {
        popup.close();
        reject(new Error(ev.data?.reason ?? "Google Drive connection failed."));
      }
    };
    window.addEventListener("message", onMsg);
    const poll = window.setInterval(() => {
      if (popup.closed) {
        cleanup();
        reject(new Error("The Google window was closed before finishing."));
      }
    }, 500);
  });
}

export async function connectDrive() {
  const popup = window.open("", "vot-drive-oauth", "width=600,height=720");
  if (!popup) throw new Error("Popup blocked. Allow popups and try again.");
  try {
    const { data, error } = await supabase.functions.invoke("drive-oauth-start", {
      body: { origin: window.location.origin },
    });
    if (error) throw new Error(await errorDetails(error));
    const done = waitForPopup(popup);
    popup.location.href = data.authorizationUrl;
    const code = await done;

    // Finish in the opener: a popup can have a separate or unavailable auth
    // storage context, especially in the preview and on mobile browsers.
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) throw new Error("Your app sign-in has expired. Sign in with Google again, then reconnect Drive.");
    const { error: completeError } = await supabase.functions.invoke("drive-oauth-complete", {
      body: { code },
      headers: { Authorization: `Bearer ${auth.session.access_token}` },
    });
    if (completeError) throw new Error(await errorDetails(completeError));

    popup.close();
    set({ connected: true, reconnectRequired: false });
    await syncNow();
  } catch (e) {
    popup.close();
    throw e;
  }
}

export async function disconnectDrive() {
  await supabase.functions.invoke("drive-sync", { body: { action: "disconnect" } });
  set({ connected: false, reconnectRequired: false });
}

export async function refreshDriveStatus() {
  const { data } = await supabase.functions.invoke("drive-sync", { body: { action: "status" } });
  set({ connected: !!data?.connected, reconnectRequired: !!data?.reconnectRequired });
}

/** Background engine: syncs on start, when back online, on focus, after local changes, and every 5 min. */
export function useDriveAutoSync() {
  const session = useSession();
  useEffect(() => {
    if (!session) {
      set({ connected: null });
      return;
    }
    refreshDriveStatus().then(() => state.connected && syncNow()).catch(() => {});
    let t: number | undefined;
    const debounced = () => {
      if (!state.connected) return;
      clearTimeout(t);
      t = window.setTimeout(() => syncNow(), 3000);
    };
    const onVis = () => document.visibilityState === "visible" && state.connected && syncNow();
    const onOnline = () => state.connected && syncNow();
    window.addEventListener("vot:entries-changed", debounced);
    window.addEventListener("vot:sites-changed", debounced);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVis);
    const iv = window.setInterval(() => state.connected && syncNow(), 5 * 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
      window.removeEventListener("vot:entries-changed", debounced);
      window.removeEventListener("vot:sites-changed", debounced);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
}
