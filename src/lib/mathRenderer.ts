import katex from 'katex'

/**
 * Normalize common Uttoron Academy / MathJax quirks before passing to KaTeX.
 */
function cleanLatexExpr(raw: string): string {
  let s = raw.trim()
  // Recover JSON-eaten LaTeX control sequences (\t -> \text/\times, \f -> \frac, \r -> \rfloor/\right)
  s = s.replace(/\t(?=(?:ext|imes|heta|o)\b)/g, '\\t')
  s = s.replace(/\f(?=rac\b)/g, '\\f')
  s = s.replace(/\r(?=(?:floor|ceil|ight|ho)\b)/g, '\\r')
  // Strip invisible Unicode function application (U+2061) and normalize non-breaking spaces
  s = s.replace(/\u2061/g, '')
  s = s.replace(/\u00a0/g, ' ')
  // Convert combining recurring-decimal dot (e.g. 0.4^ ̇) and combining overline (e.g. x ̅)
  s = s.replace(/([0-9a-zA-Z])\s*\^\s*\u0307/g, '\\dot{$1}')
  s = s.replace(/([a-zA-Z0-9])\s*\u0305/g, '\\bar{$1}')
  s = s.replace(/[\u0305\u0307]/g, '')
  // Normalize spaces after control words like `\mathrm {ab}` -> `\mathrm{ab}`
  s = s.replace(/\\(mathrm|text|mathbf|mathit|sqrt|frac)\s+\{/g, '\\$1{')
  // Brace unbraced \sqrt inside sub/superscripts: _\sqrt{e} or _\sqrt8 -> _{\sqrt{e}} / _{\sqrt{8}}
  s = s.replace(/([_^])\\sqrt(\{[^{}]*\}|[0-9a-zA-Z])/g, '$1{\\sqrt$2}')
  // Replace math-only \times inside \text{...} with Unicode ×
  s = s.replace(/\\text\{([^{}]*)\}/g, (_, inner: string) => `\\text{${inner.replace(/\\times\b/g, '×')}}`)
  // Fix stray \\} meant as closing literal \}
  s = s.replace(/\\\\\}/g, '\\}')
  // Escape unescaped % so LaTeX does not treat the remainder of the expression as a comment
  s = s.replace(/(?<!\\)%/g, '\\%')
  // Fix occasional stray double-escaped delimiters from JSON
  s = s.replace(/\\\\(?=[a-zA-Z])/g, '\\')
  // Balance unmatched \left / \right delimiters
  const leftCount = (s.match(/\\left(?![a-zA-Z])/g) || []).length
  const rightCount = (s.match(/\\right(?![a-zA-Z])/g) || []).length
  if (leftCount > rightCount) {
    s += ' \\right.'.repeat(leftCount - rightCount)
  }
  // Balance unmatched unescaped braces { ... }
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      i += 1
      continue
    }
    if (s[i] === '{') depth += 1
    else if (s[i] === '}') depth = Math.max(0, depth - 1)
  }
  if (depth > 0) {
    s += '}'.repeat(depth)
  }
  return s
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface MathSegment {
  type: 'text' | 'inline-math' | 'display-math'
  content: string
}

export type ContentBlock =
  | { type: 'text'; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }

const TABLE_SEPARATOR_RE = /^\|(?:\s*:?-{2,}:?\s*\|)+$/

function isTableRowLine(line: string): boolean {
  const trimmed = line.trim()
  return trimmed.length >= 3 && trimmed.startsWith('|') && trimmed.endsWith('|')
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim()
  const inner = trimmed.slice(1, -1)
  return inner.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim())
}

/**
 * Splits a string into plain/math text blocks and Markdown table blocks.
 * Requires a `| --- |` separator row so math expressions like `|x - 3| < 5`
 * are never mistaken for tables.
 */
export function parseContentBlocks(input: string): ContentBlock[] {
  if (!input || !input.includes('|')) {
    return input ? [{ type: 'text', content: input }] : []
  }

  const lines = input.split('\n')
  const blocks: ContentBlock[] = []
  let textBuffer: string[] = []
  let i = 0

  const flushText = () => {
    if (textBuffer.length > 0) {
      const joined = textBuffer.join('\n')
      if (joined) blocks.push({ type: 'text', content: joined })
      textBuffer = []
    }
  }

  while (i < lines.length) {
    if (
      i + 1 < lines.length &&
      isTableRowLine(lines[i]) &&
      TABLE_SEPARATOR_RE.test(lines[i + 1].trim())
    ) {
      const headers = splitTableCells(lines[i])
      const sepCells = splitTableCells(lines[i + 1])
      if (headers.length >= 2 && headers.length === sepCells.length) {
        flushText()
        const rows: string[][] = []
        i += 2
        while (i < lines.length && isTableRowLine(lines[i])) {
          const cells = splitTableCells(lines[i])
          while (cells.length < headers.length) cells.push('')
          rows.push(cells.slice(0, headers.length))
          i += 1
        }
        blocks.push({ type: 'table', headers, rows })
        continue
      }
    }
    textBuffer.push(lines[i])
    i += 1
  }

  flushText()
  return blocks
}

/**
 * Splits a Bangla + English + LaTeX string into ordered text and math segments.
 * Supports: \[...\], $$...$$, \(...\), and guarded $...$ (avoiding currency like $100).
 * Empty delimiter pairs like \[\] or \(\) are skipped so they never bridge across
 * neighboring formulas.
 */
export function parseMathSegments(input: string): MathSegment[] {
  if (!input) return []
  const segments: MathSegment[] = []
  // Match display math \[...\] or $$...$$, or inline math \(...\) or $...$ (non-greedy; allow empty pairs for \[\], $$$$, \(\))
  const pattern = /(\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\\\([\s\S]*?\\\)|\$(?!\s)(?:[^$\\]|\\.)+?(?<!\s)\$)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: input.slice(lastIndex, match.index) })
    }
    const token = match[0]
    let segType: 'inline-math' | 'display-math' | null = null
    let content = ''

    if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segType = 'display-math'
      content = token.slice(2, -2)
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      segType = 'display-math'
      content = token.slice(2, -2)
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segType = 'inline-math'
      content = token.slice(2, -2)
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segType = 'inline-math'
      content = token.slice(1, -1)
    }

    if (segType && content.trim()) {
      segments.push({ type: segType, content })
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', content: input.slice(lastIndex) })
  }
  return segments
}

export function renderKatexSafe(expr: string, displayMode: boolean): string {
  const cleaned = cleanLatexExpr(expr)
  if (!cleaned) return ''
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
      output: 'html',
    })
  } catch {
    return `<span class="font-mono text-[0.95em]">${escapeHtml(cleaned)}</span>`
  }
}
