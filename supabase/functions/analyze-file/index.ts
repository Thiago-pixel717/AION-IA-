import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { files, message, specialization } = await req.json();
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY não configurada");
    }

    console.log(`Analyzing ${files?.length || 0} files with message: ${message?.substring(0, 100)}...`);

    // Build the content array for the API
    const contentParts: any[] = [];

    // Add file analysis context
    if (files && files.length > 0) {
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          // For images, send as image content
          contentParts.push({
            type: "image_url",
            image_url: {
              url: `data:${file.type};base64,${file.base64}`,
            },
          });
        } else {
          // For documents, we'll describe them and try to extract text
          let fileDescription = `[Arquivo: ${file.name} (${file.type})]`;
          
          // For text-based files, try to decode content
          if (file.type.includes('text') || file.type.includes('json') || file.type.includes('csv')) {
            try {
              const decoded = atob(file.base64);
              fileDescription += `\n\nConteúdo do arquivo:\n${decoded.substring(0, 10000)}`;
              if (decoded.length > 10000) {
                fileDescription += "\n...(conteúdo truncado)";
              }
            } catch (e) {
              console.error("Error decoding text file:", e);
            }
          } else {
            fileDescription += "\n\n(Arquivo binário - análise baseada no contexto)";
          }
          
          contentParts.push({
            type: "text",
            text: fileDescription,
          });
        }
      }
    }

    // Add the user's message
    const userMessage = message || "Analise este arquivo e me diga o que você encontrou.";
    contentParts.push({
      type: "text",
      text: userMessage,
    });

    // Get specialization-specific context
    const specializationContexts: Record<string, string> = {
      imobiliario: "Você é um especialista em mercado imobiliário. Ao analisar documentos, foque em: contratos de compra/venda, matrículas de imóveis, laudos de avaliação, plantas, certidões, e informações relevantes para transações imobiliárias.",
      trafego: "Você é um especialista em tráfego pago e marketing digital. Ao analisar documentos, foque em: métricas de campanhas, relatórios de ads, ROI, conversões, e insights para otimização.",
      marketing: "Você é um especialista em marketing digital. Ao analisar documentos, foque em: estratégias de conteúdo, métricas de engajamento, personas, e oportunidades de crescimento.",
      medicina: "Você é um assistente educacional na área médica. Ao analisar documentos, foque em: terminologia médica, explicações didáticas, e contexto educacional. NÃO forneça diagnósticos.",
      advocacia: "Você é um assistente jurídico educacional. Ao analisar documentos, foque em: terminologia legal, explicações sobre cláusulas, e contexto jurídico. NÃO forneça aconselhamento legal.",
      programacao: "Você é um especialista em programação. Ao analisar documentos, foque em: código, arquitetura, padrões, bugs, e sugestões de melhoria.",
    };

    const specializationContext = specializationContexts[specialization] || "";

    const systemPrompt = `Você é o AION, uma IA multimodal avançada com capacidade de análise de arquivos e imagens.

${specializationContext}

Suas capacidades incluem:
- Análise detalhada de imagens (fotos, diagramas, gráficos, screenshots)
- Leitura e interpretação de documentos (PDFs, Word, Excel, etc.)
- Extração de informações relevantes
- Resposta a perguntas sobre o conteúdo dos arquivos

Ao analisar arquivos:
1. Identifique o tipo de conteúdo
2. Extraia as informações mais relevantes
3. Responda de forma clara e estruturada
4. Se houver limitações na análise, seja transparente

Responda em português brasileiro.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: contentParts },
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns minutos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos esgotados. Adicione mais créditos ao workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      
      throw new Error(`AI gateway error: ${response.status}`);
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Error in analyze-file:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
