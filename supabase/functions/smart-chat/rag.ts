import { semanticSearch } from "./embeddings.ts";

function truncate(str: string, max: number): string {
  return (str || "").length > max ? str.slice(0, max) : (str || "");
}

async function callWebSearch(query: string, specialization: string = "general"): Promise<string> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    const resp = await fetch(`${supabaseUrl}/functions/v1/web-search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${supabaseKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, searchType: specialization === "imobiliario" ? "imoveis" : "general", stream: false })
    });
    if (!resp.ok) return "";
    const data = await resp.json();
    const text = data?.text ?? "";
    return typeof text === "string" ? text : "";
  } catch (_) {
    return "";
  }
}

export type AnswerRagResult = {
  injectedContext: string;
  ragUsed: boolean;
  ragSufficient: boolean;
  scores: number[];
  best: number;
};

export async function answerQueryRAG(question: string, opts: { specialization?: string; topK?: number } = {}): Promise<AnswerRagResult> {
  const specialization = opts.specialization || "general";
  const topK = typeof opts.topK === "number" ? opts.topK : Number(Deno.env.get("RAG_TOPK") || 3);
  const GOOD = parseFloat(Deno.env.get("RAG_GOOD_THRESHOLD") || "0.75");
  const MED = parseFloat(Deno.env.get("RAG_MEDIUM_THRESHOLD") || Deno.env.get("RAG_THRESHOLD_OK") || "0.6");

  const results = await semanticSearch(question, topK);
  const scores = results.map(r => Number(r.similarity || 0));
  const best = scores.length ? Math.max(...scores) : 0;

  let ragUsed = false;
  let ragSufficient = false;
  let injectedContext = "";

  if (best >= GOOD) {
    ragUsed = true; ragSufficient = true;
    const lines = results.slice(0, Math.min(3, results.length)).map(r => `- ${r.title || "Documento"}: ${truncate(r.content || "", 400)}`);
    injectedContext = truncate(lines.join("\n"), 6000);
  } else if (best >= MED) {
    ragUsed = true; ragSufficient = false;
    const lines = results.slice(0, Math.min(3, results.length)).map(r => `- ${r.title || "Documento"}: ${truncate(r.content || "", 300)}`);
    injectedContext = truncate(lines.join("\n"), 6000);
  } else {
    const web = await callWebSearch(question, specialization);
    injectedContext = truncate(web, 6000);
  }

  return { injectedContext, ragUsed, ragSufficient, scores, best };
}
