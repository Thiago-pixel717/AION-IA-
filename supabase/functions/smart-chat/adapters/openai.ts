export async function openaiChatCompletion(messages: Array<{ role: string; content: string }>, model?: string, timeoutMs = 8000): Promise<string> {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) throw new Error("OpenAI API key not configured");
  const usedModel = model || Deno.env.get("OPENAI_MODEL") || "gpt-3.5-turbo";
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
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
