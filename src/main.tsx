import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/noto-sans-bengali/bengali-400.css'
import '@fontsource/noto-sans-bengali/bengali-500.css'
import '@fontsource/noto-sans-bengali/bengali-600.css'
import '@fontsource/noto-sans-bengali/bengali-700.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-600.css'
import './index.css'
import App from './App'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { hydrateStorageFromNative } from './lib/nativeStorage'
import { initOfflineContentStore } from './lib/offlineContentStore'
import { confirmOtaBoot } from './lib/nativePlatform'

// Global error guards so unhandled async rejections never crash the WebView silently
window.addEventListener('unhandledrejection', (event) => {
  console.error('[BCS Archive] Unhandled promise rejection:', event.reason)
  event.preventDefault()
})

window.addEventListener('error', (event) => {
  console.error('[BCS Archive] Unhandled runtime error:', event.error ?? event.message)
})

async function bootstrap() {
  try {
    await Promise.allSettled([
      hydrateStorageFromNative(1500),
      initOfflineContentStore(),
    ])
  } catch (err) {
    console.warn('[BCS Archive] Startup hydration warning:', err)
  }

  const rootEl = document.getElementById('root')
  if (!rootEl) return

  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  )

  void confirmOtaBoot()
}

void bootstrap()
