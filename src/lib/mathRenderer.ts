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
