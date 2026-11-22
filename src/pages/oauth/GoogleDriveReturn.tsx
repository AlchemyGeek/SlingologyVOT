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
      setMessage(params.get("error") ?? "Connection did not complete.");
      notify("appUserConnectorOAuthFailed");
      return;
    }
    const code = params.get("code");
    if (!code) {
      setMessage("Connection completed without a code.");
      notify("appUserConnectorOAuthFailed");
      return;
    }
    supabase.functions.invoke("drive-oauth-complete", { body: { code } }).then(({ error }) => {
      if (error) {
        setMessage("Could not finish the connection.");
        notify("appUserConnectorOAuthFailed");
      } else notify("appUserConnectorOAuthComplete");
    });
  }, []);
  return <p className="p-6 text-center text-sm text-muted-foreground">{message}</p>;
}
