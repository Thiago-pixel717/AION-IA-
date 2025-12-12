export interface MemoryItem { text: string; score?: number; meta?: any }
export interface Preferences { no_emojis?: boolean }
export interface BuildContextInput {
  messages: Array<{ role: string; content: string }>
  recall?: MemoryItem[]
  preferences?: Preferences
  systemInstructions?: string[]
  styleInstructions?: string[]
  includeLogs?: boolean
  logs?: string[]
  officeAsk?: boolean
  projectAsk?: boolean
}
export interface BuildContextOutput {
  system: string
  usedRecall: MemoryItem[]
  sensitiveFound: boolean
}
function isSensitiveMemory(text: string): boolean {
  const t = (text || "").toString()
  const lower = t.toLowerCase()
  if (/\bcpf\b/.test(lower)) return true
  if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(t)) return true
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t)) return true
  if (/(telefone|celular|whats?app|whats)/i.test(t) && /\b\+?\d[\d\s().-]{7,}\b/.test(t)) return true
  if (/\b(rua|avenida|av\.?|estrada|rodovia|alameda|travessa)\b[^\n]*\b\d{1,5}\b/i.test(t)) return true
  if (/\bcep\b|\b\d{5}-?\d{3}\b/i.test(t)) return true
  return false
}
function top2NonSensitive(recall?: MemoryItem[]) {
  const items = Array.isArray(recall) ? recall.slice().sort((a,b)=>(b.score||0)-(a.score||0)) : []
  const filtered = items.filter(it => it && it.text && !isSensitiveMemory(it.text)).slice(0,2)
  const sensitiveFound = (items.find(it => it && it.text && isSensitiveMemory(it.text)) ? true : false)
  return { list: filtered, sensitiveFound }
}
export function buildContext(input: BuildContextInput): BuildContextOutput {
  const parts: string[] = []
  const sys = (input.systemInstructions || []).filter(Boolean).join("\n")
  const style = (input.styleInstructions || []).filter(Boolean).join("\n")
  if (sys) parts.push(sys)
  if (style) parts.push(style)
  const { list, sensitiveFound } = top2NonSensitive(input.recall)
  const officeOrProject = !!(input.officeAsk || input.projectAsk)
  if (!officeOrProject && list.length) {
    const recallLines: string[] = []
    for (let i=0;i<list.length;i++) {
      const item = list[i]!
      const txt = (item.text || "").toString()
      const trimmed = txt.length > 600 ? `${txt.slice(0,600)}…` : txt
      const score = typeof item.score === 'number' ? ` (score=${item.score.toFixed(3)})` : ''
      recallLines.push(`${i+1}.${score}\n${trimmed}`)
    }
    parts.push([`Memórias relevantes (não verbalizar):`, recallLines.join("\n\n")].join("\n"))
  }
  if (input.includeLogs && input.logs && input.logs.length) {
    parts.push(`Sinais internos: ${input.logs.slice(0,6).join(' | ')}`)
  }
  const system = parts.join("\n\n")
  return { system, usedRecall: list, sensitiveFound }
}
