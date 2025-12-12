/// <reference lib="dom" />
/// <reference lib="deno.ns" />

async function main() {
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error("Missing SUPABASE_URL or KEY env vars");
    Deno.exit(1);
  }

  const query = Deno.args[0] || "apartamento 2 quartos Suzano preço 2025";
  const searchType = Deno.args[1] || "imoveis"; // imoveis | general

  const resp = await fetch(`${SUPABASE_URL}/functions/v1/web-search`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, searchType, stream: false }),
  });
  const text = await resp.text();
  console.log("Status:", resp.status);
  console.log("Body:\n", text);
}

if (import.meta.main) {
  main();
}
