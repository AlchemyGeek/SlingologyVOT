import { useEffect, useRef, useState } from "react";

export default function GoogleDriveReturn() {
  const [message, setMessage] = useState("Finishing Google Drive connection…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const notify = (type: string, reason?: string, code?: string) => {
      window.opener?.postMessage({ type, connectorId: "google_drive", reason, code }, window.location.origin);
    };
    if (params.get("success") !== "true") {
      const reason = [params.get("error"), params.get("error_description")].filter(Boolean).join(": ") || "Connection did not complete.";
      console.error("Google Drive OAuth failed", reason);
      setMessage(reason);
      notify("appUserConnectorOAuthFailed", reason);
      window.close();
      return;
    }
    const code = params.get("code");
    if (!code) {
      setMessage("Connection completed without a code.");
      notify("appUserConnectorOAuthFailed", "Connection completed without a code.");
      window.close();
      return;
    }
    if (!window.opener || window.opener.closed) {
      setMessage("Please return to the original Slingology window and reconnect Google Drive.");
      return;
    }

    // The signed-in opener exchanges the code. This popup may not share the
    // opener's auth storage, so invoking the authenticated function here can
    // incorrectly fail with sign_in_required.
    notify("appUserConnectorOAuthCode", undefined, code);
    setMessage("Google approved. Finishing the connection in the original Slingology window…");
  }, []);

  return <p className="p-6 text-center text-sm text-muted-foreground">{message}</p>;
}
