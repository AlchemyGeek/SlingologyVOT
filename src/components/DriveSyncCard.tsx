import { useEffect, useState } from "react";
import { Cloud, Loader2, LogOut, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { connectDrive, disconnectDrive, refreshDriveStatus, syncNow, useDriveState, useSession } from "@/lib/drive-sync";

const GoogleG = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

export function DriveSyncCard() {
  const session = useSession();
  const drive = useDriveState();
  const [busy, setBusy] = useState(false);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    refreshDriveStatus().catch(() => {});
  }, [userId]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast({ title: ok });
    } catch (e) {
      toast({ title: "Something went wrong", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const signIn = () =>
    run(async () => {
      const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/settings" });
      if (r.error) throw r.error;
    });

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <p className="text-sm text-muted-foreground">
        Optional: keep checks and sites in sync across your devices through your own Google Drive. Data is still kept on this device and works offline. Sync runs only when you tap Sync now.
      </p>
      {session === undefined ? null : !session ? (
        <Button onClick={signIn} disabled={busy} className="w-full h-10 gap-2.5 bg-[#FFFFFF] text-[#1F1F1F] border border-[#747775] hover:bg-[#F2F2F2]">
          <GoogleG /> Sign in with Google
        </Button>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Signed in as {session.user.email}</p>
          {drive.connected ? (
            <>
              <div className="flex items-center gap-2 text-sm">
                <Cloud className="h-4 w-4 text-primary" />
                <span>
                  Google Drive is connected
                  {drive.lastSyncedAt && ` · last synced ${new Date(drive.lastSyncedAt).toLocaleString()}`}
                </span>
              </div>
              {drive.error && <p className="text-xs text-destructive">{drive.error}</p>}
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={drive.syncing} onClick={() => run(syncNow, "Synced with Google Drive")}>
                  {drive.syncing ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1.5" />}
                  Sync now
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => run(disconnectDrive, "Google Drive disconnected")}>
                  Turn off
                </Button>
              </div>
            </>
          ) : (
            <>
              {drive.reconnectRequired && <p className="text-xs text-destructive">Your Google Drive access needs to be renewed.</p>}
              <Button className="w-full" disabled={busy || drive.connected === null} onClick={() => run(connectDrive, "Connected to Google Drive")}>
                <Cloud className="h-4 w-4 mr-1.5" />
                {drive.reconnectRequired ? "Reconnect Google Drive" : "Connect Google Drive"}
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" className="w-full" onClick={() => run(() => supabase.auth.signOut())}>
            <LogOut className="h-4 w-4 mr-1.5" /> Sign out
          </Button>
        </>
      )}
    </div>
  );
}
