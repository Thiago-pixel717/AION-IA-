/// <reference lib="dom" />
/// <reference path="../functions/_types.d.ts" />
import "https://deno.land/std@0.168.0/dotenv/load.ts";
// Deno script: smoke test for smart-chat Edge Function
// Usage:
//   deno run -A supabase/tests/smoke-smart-chat.ts
// Requires env:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars");
  Deno.exit(1);
}

const decoder = new TextDecoder();

async function testCase(label: string, specialization: string, query: string, shouldNeedSearch: boolean) {
  const resp = await fetch(`${url}/functions/v1/smart-chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ specialization, messages: [{ role: "user", content: query }] }),
  });

  const xSearchNeeded = resp.headers.get("x-search-needed");
  const xRagUsed = resp.headers.get("x-rag-used");
  const xProvider = resp.headers.get("x-provider");

  // Read first SSE chunk
  const reader = resp.body?.getReader();
  let firstChunk = "";
  if (reader) {
    const { value } = await reader.read();
    if (value) firstChunk = decoder.decode(value);
  }

  const need = xSearchNeeded === "true";
  const pass = need === shouldNeedSearch;

  console.log(`\n[smart-chat] ${label}`);
  console.log(`specialization=${specialization}`);
  console.log(`X-Search-Needed=${xSearchNeeded} | X-RAG-Used=${xRagUsed} | X-Provider=${xProvider}`);
  console.log(`First SSE chunk:`, firstChunk.slice(0, 240).replace(/\n/g, "\\n"));
  console.log(pass ? "RESULT: PASS" : `RESULT: FAIL (expected ${shouldNeedSearch})`);
}

if (import.meta.main) {
  const path = new URL("./sample-chats.json", import.meta.url);
  const tests = JSON.parse(await Deno.readTextFile(path));
  for (const t of tests) {
    await testCase(t.label, t.specialization, t.query, t.shouldNeedSearch);
  }
}
