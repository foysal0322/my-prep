import { memo, useMemo } from 'react'
import { parseContentBlocks, parseMathSegments, renderKatexSafe } from '../lib/mathRenderer'

interface MathTextProps {
  text: string
  className?: string
  preserveLineBreaks?: boolean
}

function InlineMathContent({
  text,
  preserveLineBreaks = true,
}: {
  text: string
  preserveLineBreaks?: boolean
}) {
  const segments = useMemo(() => parseMathSegments(text), [text])

  if (!text) return null

  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'inline-math') {
          const html = renderKatexSafe(seg.content, false)
          return (
            <span
              key={idx}
              className="inline-block align-baseline mx-0.5"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        }
        if (seg.type === 'display-math') {
          const html = renderKatexSafe(seg.content, true)
          return (
            <span
              key={idx}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        }
        if (!preserveLineBreaks || !seg.content.includes('\n')) {
          return <span key={idx}>{seg.content}</span>
        }
        const lines = seg.content.split('\n')
        return (
          <span key={idx}>
            {lines.map((line, li) => (
              <span key={li}>
                {line}
                {li < lines.length - 1 && <br />}
              </span>
            ))}
          </span>
        )
      })}
    </>
  )
}

export const MathText = memo(function MathText({
  text,
  className = '',
  preserveLineBreaks = true,
}: MathTextProps) {
  const blocks = useMemo(() => parseContentBlocks(text), [text])

  if (!text) return null

  return (
    <span className={className}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'table') {
          return (
            <span
              key={bIdx}
              className="my-2.5 block overflow-x-auto rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]"
            >
              <table className="w-full border-collapse text-left text-[13.5px] leading-snug">
                <thead className="bg-[var(--paper-recessed)] text-[var(--ink-primary)]">
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="border-b border-r last:border-r-0 border-[var(--paper-border)] px-3 py-2 font-semibold"
                      >
                        <InlineMathContent text={h} preserveLineBreaks={false} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--paper-border)]">
                  {block.rows.map((row, ri) => (
                    <tr
                      key={ri}
                      className="even:bg-[var(--paper-bg)]/55 transition-colors hover:bg-[var(--paper-recessed)]/45"
                    >
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="border-r last:border-r-0 border-[var(--paper-border)] px-3 py-2 align-top text-[var(--ink-primary)]"
                        >
                          <InlineMathContent text={cell} preserveLineBreaks={false} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </span>
          )
        }

        const content = block.content.replace(/^\n+|\n+$/g, '')
        if (!content) return null
        return (
          <span key={bIdx} className={blocks.length > 1 ? 'block' : undefined}>
            <InlineMathContent text={content} preserveLineBreaks={preserveLineBreaks} />
          </span>
        )
      })}
    </span>
  )
})
