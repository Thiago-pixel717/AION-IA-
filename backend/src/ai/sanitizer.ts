export interface SanitizeOptions { noEmojis?: boolean }

export function sanitize(text: string, opts?: SanitizeOptions): string {
  const rawText = text || '';
  const lines = rawText.split(/\r?\n/);
  let inCodeBlock = false;
  const outLines: string[] = [];
  let foundSourcesHeading = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i] || '';

    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      outLines.push(line);
      continue;
    }

    if (inCodeBlock) {
      outLines.push(line);
      continue;
    }

    // Convert markdown headings to plain lines (keep content)
    line = line.replace(/^[ \t]*#{1,6}[ \t]*([^\n]+)\s*$/g, '$1');

    // Normalize bullets '*' and '•' at start of line to '- '
    line = line.replace(/^\s*\*\s+/g, '- ');
    line = line.replace(/^\s*•\s+/g, '- ');

    // Canonicalize search result bullets: "- 1. [Title](URL)" or "- [Title](URL)" → "- Title — [link](URL)"
    line = line.replace(/^\s*-\s*(?:\d+\.\s*)?\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*$/g, (_m, t, u) => `- ${t} — [link](${u})`);

    // Collapse duplicate "Resultados de pesquisa" headings, keep first and normalize label
    const normalized = line.replace(/^[ \t]*#{1,6}[ \t]*/, '').trim().toLowerCase();
    if (normalized.startsWith('resultados de pesquisa')) {
      if (!foundSourcesHeading) {
        line = 'Resultados de pesquisa:';
        foundSourcesHeading = true;
      } else {
        line = '';
      }
    }

    outLines.push(line);
  }

  let out = outLines.join('\n');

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
