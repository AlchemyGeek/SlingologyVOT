import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function GoogleDriveReturn() {
  const [message, setMessage] = useState("Finishing Google Drive connection…");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const notify = (type: string, reason?: string) => {
      window.opener?.postMessage({ type, connectorId: "google_drive", reason }, window.location.origin);
      window.close();
    };
    if (params.get("success") !== "true") {
      const reason = [params.get("error"), params.get("error_description")].filter(Boolean).join(": ") || "Connection did not complete.";
      console.error("Google Drive OAuth failed", Object.fromEntries(params));
      setMessage(reason);
      notify("appUserConnectorOAuthFailed", reason);
      return;
    }
    const code = params.get("code");
    if (!code) {
      setMessage("Connection completed without a code.");
      notify("appUserConnectorOAuthFailed");
      return;
    }
    supabase.functions.invoke("drive-oauth-complete", { body: { code } }).then(async ({ error }) => {
      if (error) {
        let reason = error.message;
        try { reason = await (error as { context?: Response }).context?.text() ?? reason; } catch { /* keep message */ }
        setMessage("Could not finish the connection: " + reason);
        notify("appUserConnectorOAuthFailed", reason);
      } else notify("appUserConnectorOAuthComplete");
    });
  }, []);
  return <p className="p-6 text-center text-sm text-muted-foreground">{message}</p>;
}
