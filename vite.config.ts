import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Excludes redundant legacy KaTeX .woff and .ttf font files from dist/assets/
 * while retaining all .woff2 KaTeX fonts (saves ~800 KB cleanly on modern
 * Android WebView & browsers with zero math rendering loss).
 */
function stripLegacyKatexFonts(): Plugin {
  const legacyKatexFontRe = /(?:^|\/)KaTeX_[^/]*\.(?:woff|ttf)$/i
  const legacyKatexCssFallbackRe =
    /,?\s*url\([^)]*KaTeX_[^)]*\.(?:woff|ttf)[^)]*\)\s*format\(["']?(?:woff|truetype)["']?\)/gi

  return {
    name: 'strip-legacy-katex-fonts',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type === 'asset' && legacyKatexFontRe.test(fileName)) {
          delete bundle[fileName]
          continue
        }
        if (
          output.type === 'asset' &&
          fileName.endsWith('.css') &&
          typeof output.source === 'string'
        ) {
          output.source = output.source.replace(legacyKatexCssFallbackRe, '')
        }
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), stripLegacyKatexFonts()],
  server: {
    port: 5173,
    host: true,
  },
})
