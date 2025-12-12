export async function groqChatCompletion(messages: Array<{ role: string; content: string }>, model?: string, timeoutMs = 8000): Promise<string> {
  const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
  if (!GROQ_API_KEY) throw new Error("Groq API key not configured");
  const usedModel = (model || Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile").replace(/^groq\//, "");
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: usedModel, messages, temperature: 0.2 }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || "";
    return typeof text === "string" ? text : "";
  } finally {
    clearTimeout(id);
  }
}
