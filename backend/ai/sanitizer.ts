export interface SanitizeOptions { noEmojis?: boolean }

export function sanitize(text: string, opts?: SanitizeOptions): string {
  let out = text || '';
  // Convert markdown headings to plain lines (keep content)
  out = out.replace(/^[ \t]*#{1,6}[ \t]*([^\n]+)\s*$/gm, '$1');
  // Normalize bullets '*' and '•' at start of line to '- '
  out = out.replace(/^\s*\*\s+/gm, '- ');
  out = out.replace(/^\s*•\s+/gm, '- ');
  // Remove all remaining asterisks
  out = out.replace(/\*/g, '');
  // Remove filler intros / meta-talk
  out = out.replace(/^\s*claro,?\s+posso\s+te\s+ajudar!?\s*/i, '');
  out = out.replace(/^\s*posso\s+(te\s+)?ajudar(\s+com\s+(sua|a)\s+(pergunta|du[úu]vida))?[.!?\s-]*\s*/i, '');
  out = out.replace(/^\s*estou\s+aqui\s+para\s+(ajudar|te\s+ajudar)[^.\n]*[.\n]?\s*/i, '');
  out = out.replace(/^\s*voc[eê]\s+est[áa]\s+procurando[^.\n]*[.\n]?\s*/i, '');
  out = out.replace(/^\s*a\s+pergunta\s+é\s+sobre[^.\n]*[.\n]?\s*/i, '');
  out = out.replace(/^\s*posso\s+verificar[^.\n]*[.\n]?\s*/i, '');
  // Canonicalize search result bullets: "- 1. [Title](URL)" or "- [Title](URL)" → "- Title — [link](URL)"
  out = out.replace(/^\s*-\s*(?:\d+\.\s*)?\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*$/gm, (_m, t, u) => `- ${t} — [link](${u})`);
  // Collapse duplicate "Resultados de pesquisa" headings, keep first and normalize label
  {
    const lines = out.split(/\r?\n/);
    let found = false;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i] || '';
      const normalized = raw.replace(/^[ \t]*#{1,6}[ \t]*/, '').trim().toLowerCase();
      if (normalized.startsWith('resultados de pesquisa')) {
        if (!found) {
          lines[i] = 'Resultados de pesquisa:';
          found = true;
        } else {
          lines[i] = '';
        }
      }
    }
    out = lines.join('\n');
  }
  // Compact excess blank lines
  out = out.replace(/\n{3,}/g, '\n\n');
  // Optionally strip emojis if preferences require
  const noEmojis = !!opts?.noEmojis;
  if (noEmojis) {
    try {
      // Remove most pictographic emojis
      out = out.replace(/\p{Extended_Pictographic}/gu, '');
    } catch {
      // Fallback basic ranges
      out = out.replace(/[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F64F}\u{2600}-\u{27BF}]/gu, '');
    }
  }
  return out.trim();
}
