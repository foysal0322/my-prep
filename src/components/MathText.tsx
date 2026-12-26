import { memo, useMemo } from 'react'
import { parseMathSegments, renderKatexSafe } from '../lib/mathRenderer'

interface MathTextProps {
  text: string
  className?: string
  preserveLineBreaks?: boolean
}

export const MathText = memo(function MathText({
  text,
  className = '',
  preserveLineBreaks = true,
}: MathTextProps) {
  const segments = useMemo(() => parseMathSegments(text), [text])

  if (!text) return null

  return (
    <span className={className}>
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
    </span>
  )
})
