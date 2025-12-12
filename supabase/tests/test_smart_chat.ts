/// <reference lib="dom" />

async function main() {
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error("Missing SUPABASE_URL or KEY env vars");
    Deno.exit(1);
  }

  const specialization = Deno.args[0] || "imobiliario";
  const question = Deno.args[1] || "Qual o preço médio de apartamento 2 quartos em Suzano em 2025?";

  const messages = [
    { role: "system", content: "Teste" },
    { role: "user", content: question },
  ];

  const resp = await fetch(`${SUPABASE_URL}/functions/v1/smart-chat`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messages, specialization }),
  });

  console.log("Status:", resp.status);
  console.log("X-Provider:", resp.headers.get("X-Provider"));
  console.log("X-Fallback:", resp.headers.get("X-Fallback"));
  console.log("X-Search-Needed:", resp.headers.get("X-Search-Needed"));
  console.log("X-Search-Reason:", decodeURIComponent(resp.headers.get("X-Search-Reason") || ""));
  console.log("X-RAG-Used:", resp.headers.get("X-RAG-Used"));

  const reader = resp.body?.getReader();
  if (!reader) {
    const text = await resp.text();
    console.log("Body:\n", text);
    return;
  }
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value);
    console.log(chunk);
  }
}

if (import.meta.main) {
  main();
}
