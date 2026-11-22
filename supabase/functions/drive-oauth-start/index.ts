import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { authorizeAppUserOAuth } from "../_shared/appUserConnector.ts";
import { GOOGLE_DRIVE_SCOPES } from "../_shared/appUserScopes.ts";
import { getUser } from "../_shared/auth.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "sign_in_required" }, 401);
    const clientAPIKey = Deno.env.get("GOOGLE_DRIVE_APP_USER_CONNECTOR_CLIENT_API_KEY");
    if (!clientAPIKey) return json({ error: "not_configured" }, 500);
    const { origin } = await req.json();
    let u: URL;
    try { u = new URL(String(origin)); } catch { return json({ error: "invalid_origin" }, 400); }
    if (!/^https?:$/.test(u.protocol)) return json({ error: "invalid_origin" }, 400);
    const { authorizationUrl } = await authorizeAppUserOAuth({
      gatewayBaseUrl: "https://connector-gateway.lovable.dev",
      connectorId: "google_drive",
      appUserId: user.id,
      clientAPIKey,
      returnUrl: new URL("/oauth/google-drive/return", u.origin).toString(),
      credentialsConfiguration: { scopes: GOOGLE_DRIVE_SCOPES },
    });
    return json({ authorizationUrl });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
