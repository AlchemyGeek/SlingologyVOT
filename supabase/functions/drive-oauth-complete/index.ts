import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { exchangeAppUserOAuthCode } from "../_shared/appUserConnector.ts";
import { saveConnectionKeyForUser } from "../_shared/appUserConnections.ts";
import { getUser } from "../_shared/auth.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "sign_in_required" }, 401);
    const { code } = await req.json();
    if (typeof code !== "string" || !code || code.length > 2000) return json({ error: "invalid_code" }, 400);
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode("https://connector-gateway.lovable.dev", code);
    if (connectorId !== "google_drive") return json({ error: "wrong_connector" }, 400);
    await saveConnectionKeyForUser(user.id, connectorId, connectionAPIKey);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
