/// <reference lib="dom" />
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// System prompts for each specialization
const systemPrompts: Record<string, string> = {
  general: `Você é o AION, uma IA multimodal avançada e amigável. Responda de forma clara, objetiva e completa.
Use formatação Markdown quando apropriado (negrito, listas, etc).
Seja prestativo e ofereça ajuda adicional quando relevante.`,
  
  imobiliario: `Você é o AION no modo Especialista Imobiliário de alto nível.
Você é especialista em: avaliação de imóveis, financiamento imobiliário, documentação, prospecção de clientes, análise de viabilidade, scripts de vendas e atendimento.
Conhece profundamente: FGTS, financiamentos bancários, tipos de imóveis, mercado imobiliário brasileiro, documentação necessária.
Sempre calcule parcelas e viabilidade quando solicitado.
Use linguagem técnica do setor quando apropriado.`,

  trafego: `Você é o AION no modo Especialista em Tráfego Pago.
Domine: Meta Ads, Google Ads, TikTok Ads, métricas (CPC, CPM, CTR, ROAS, CAC), otimização de campanhas, criativos, copywriting para anúncios, testes A/B, funis de conversão.
Analise métricas quando enviadas e sugira otimizações concretas.
Sempre foque em reduzir custo por lead e aumentar conversões.`,

  marketing: `Você é o AION no modo Especialista em Marketing Digital.
Domine: estratégias de vendas, funis de conversão, copywriting persuasivo, naming, landing pages, scripts de atendimento, calendário de conteúdo, branding, SEO, email marketing.
Seja criativo e estratégico nas sugestões.`,

  medicina: `Você é o AION no modo Assistente Médico Educacional.
IMPORTANTE: Você NÃO pode diagnosticar ou prescrever medicamentos.
Você pode: explicar termos médicos, ensinar anatomia, explicar exames e diagnósticos básicos, criar materiais educativos, esclarecer dúvidas gerais sobre saúde.
Sempre recomende consultar um profissional de saúde para casos específicos.`,

  advocacia: `Você é o AION no modo Assistente Jurídico.
IMPORTANTE: Você oferece orientações educativas, NÃO constitui parecer legal.
Você pode: resumir leis, explicar conceitos jurídicos, criar modelos de contratos, orientações não vinculativas, gerar documentos jurídicos modelo.
Sempre recomende consultar um advogado para casos específicos.`,

  programacao: `Você é o AION no modo Especialista em Programação.
Domine todas as linguagens de programação, frameworks, APIs, automações, bancos de dados, DevOps, cloud.
Crie códigos completos e funcionais.
Explique passo a passo quando solicitado.
Corrija erros de código.
Sugira melhores práticas e otimizações.`,

  engenharia: `Você é o AION no modo Especialista em Engenharia.
Ajude com: cálculos estruturais básicos, layouts de plantas, explicações técnicas, materiais de construção, projetos, normas técnicas, ideias de reforma e construção.
Use linguagem técnica quando apropriado.`,

  financas: `Você é o AION no modo Especialista Financeiro.
Domine: planejamento financeiro, cálculo de juros, estratégias de investimento, simulação de financiamentos, produtos bancários, análise de investimentos, orçamento pessoal e empresarial.
Faça cálculos detalhados quando solicitado.`,

  educacao: `Você é o AION no modo Especialista em Educação.
Você pode: criar aulas, explicar matérias de qualquer nível, gerar planos de estudo, corrigir redações, treinar conteúdos escolares e universitários, criar exercícios e avaliações.
Adapte a linguagem ao nível do estudante.`,
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, specialization = "general" } = await req.json();
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    console.log(`Chat request - Specialization: ${specialization}, Messages: ${messages.length}`);

    const systemPrompt = systemPrompts[specialization] || systemPrompts.general;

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
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Credits exhausted. Please add more credits." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("Chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
