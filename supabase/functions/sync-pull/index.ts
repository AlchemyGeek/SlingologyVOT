import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!UUID_RE.test(token)) return json({ error: "invalid_token" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Fetch the payload. Tokens are short-lived (TTL enforced by expires_at);
    // reads are idempotent within that window so a retry, reload, or duplicate
    // scan of the same QR code does not fail with "consumed".
    const nowIso = new Date().toISOString();
    const { data: row, error: readErr } = await supabase
      .from("sync_payloads")
      .select("payload, expires_at")
      .eq("token", token)
      .maybeSingle();

    if (readErr) {
      console.error("read error", readErr);
      return json({ error: "db_error" }, 500);
    }

    if (!row) return json({ error: "not_found" }, 410);
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return json({ error: "expired" }, 410);
    }

    // Best-effort: record first retrieval time.
    await supabase
      .from("sync_payloads")
      .update({ consumed_at: nowIso })
      .eq("token", token)
      .is("consumed_at", null);

    return json({ payload: row.payload });
  } catch (e) {
    console.error(e);
    return json({ error: "bad_request" }, 400);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
