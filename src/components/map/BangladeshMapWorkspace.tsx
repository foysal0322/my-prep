import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Map as MapIcon, RefreshCw } from 'lucide-react'
import type {
  BangladeshGeometryData,
  BangladeshLayersData,
  DistrictGeo,
  MapCategoryId,
  MapLayerId,
  MapMarker,
  MapOverlayId,
  MapQuizQuestion,
  MapRiverPath,
} from '../../types/map'
import type { BCSQuestion } from '../../types/question'
import {
  clearMapLoaderCache,
  loadBangladeshGeometry,
  loadBangladeshLayers,
} from '../../lib/mapLoader'
import { projectLonLat } from '../../lib/mapProjection'
import {
  BangladeshMapCanvas,
  type MapFocusTarget,
  type MapQuizHighlightState,
  type MapSelection,
} from './BangladeshMapCanvas'
import { MapDetailPanel } from './MapDetailPanel'
import { MapLayerSelector, type MapSearchHit } from './MapLayerSelector'
import { MapQuizPanel } from './MapQuizPanel'

export interface BangladeshMapWorkspaceProps {
  allQuestions: BCSQuestion[]
  theme: 'light' | 'dark'
  initialLayerId?: MapLayerId
  onLayerChange?: (layerId: MapLayerId) => void
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void
}

const DEFAULT_OVERLAYS: Record<MapOverlayId, boolean> = {
  rivers: false,
  borders: false,
  ports: false,
  sectors_1971: false,
  labels: true,
}

function buildOverlaysForLayer(
  defaultOverlays?: MapOverlayId[]
): Record<MapOverlayId, boolean> {
  const next: Record<MapOverlayId, boolean> = {
    rivers: false,
    borders: false,
    ports: false,
    sectors_1971: false,
    labels: true,
  }
  if (!defaultOverlays || defaultOverlays.length === 0) return next
  next.labels = defaultOverlays.includes('labels')
  for (const id of defaultOverlays) {
    next[id] = true
  }
  return next
}

function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy
}

export function BangladeshMapWorkspace({
  allQuestions,
  theme,
  initialLayerId,
  onLayerChange,
  onRegisterBackHandler,
}: BangladeshMapWorkspaceProps) {
  const [geometry, setGeometry] = useState<BangladeshGeometryData | null>(null)
  const [layersData, setLayersData] = useState<BangladeshLayersData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [activeLayerId, setActiveLayerId] = useState<MapLayerId>(
    initialLayerId ?? 'divisions'
  )
  const [activeCategoryId, setActiveCategoryId] =
    useState<MapCategoryId>('administration')
  const [activeEraId, setActiveEraId] = useState<string | null>(null)
  const [overlays, setOverlays] =
    useState<Record<MapOverlayId, boolean>>(DEFAULT_OVERLAYS)

  const [selection, setSelection] = useState<MapSelection>(null)
  const [highlightedUpazilaBn, setHighlightedUpazilaBn] = useState<string | null>(
    null
  )
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null)
  const focusCounterRef = useRef(0)

  // Quiz mode state
  const [quizMode, setQuizMode] = useState(false)
  const [quizCategory, setQuizCategory] = useState<string>('সব বিষয়')
  const [quizDeck, setQuizDeck] = useState<MapQuizQuestion[]>([])
  const [quizIndex, setQuizIndex] = useState(0)
  const [quizStatus, setQuizStatus] = useState<'answering' | 'correct' | 'wrong'>(
    'answering'
  )
  const [quizGuessedId, setQuizGuessedId] = useState<string | null>(null)
  const [quizHintVisible, setQuizHintVisible] = useState(false)
  const [quizScore, setQuizScore] = useState(0)
  const [quizAttempted, setQuizAttempted] = useState(0)
  const [quizStreak, setQuizStreak] = useState(0)
  const [quizBestStreak, setQuizBestStreak] = useState(0)

  // Parallel load of geometry + layers
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    Promise.all([loadBangladeshGeometry(), loadBangladeshLayers()])
      .then(([geo, layers]) => {
        if (cancelled) return
        setGeometry(geo)
        setLayersData(layers)

        const validInitial = initialLayerId
          ? layers.layers.find((l) => l.id === initialLayerId)
          : undefined
        const firstLayer = validInitial ?? layers.layers[0]
        if (firstLayer) {
          setActiveLayerId(firstLayer.id)
          setActiveCategoryId(firstLayer.categoryId)
          setActiveEraId(firstLayer.eras?.[0]?.id ?? null)
          setOverlays(buildOverlaysForLayer(firstLayer.defaultOverlays))
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const msg =
          err instanceof Error
            ? err.message
            : 'মানচিত্রের ডেটা লোড করা যায়নি।'
        setLoadError(msg)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadNonce])

  // Sync external initialLayerId changes (e.g. browser hash back/forward)
  useEffect(() => {
    if (!layersData || !initialLayerId) return
    const target = layersData.layers.find((l) => l.id === initialLayerId)
    if (!target || target.id === activeLayerId) return
    setActiveLayerId(target.id)
    setActiveCategoryId(target.categoryId)
    setActiveEraId(target.eras?.[0]?.id ?? null)
    setOverlays(buildOverlaysForLayer(target.defaultOverlays))
  }, [initialLayerId, layersData, activeLayerId])

  const activeLayer = useMemo(() => {
    if (!layersData) return null
    return (
      layersData.layers.find((l) => l.id === activeLayerId) ??
      layersData.layers[0] ??
      null
    )
  }, [layersData, activeLayerId])

  const activeEra = useMemo(() => {
    if (!activeLayer?.eras || activeLayer.eras.length === 0) return null
    return activeLayer.eras.find((e) => e.id === activeEraId) ?? activeLayer.eras[0]
  }, [activeLayer, activeEraId])

  const districtById = useMemo(
    () => new Map((geometry?.districts ?? []).map((d) => [d.id, d])),
    [geometry]
  )

  const triggerFocus = useCallback((x: number, y: number, zoom = 2.4) => {
    focusCounterRef.current += 1
    setFocusTarget({ x, y, zoom, key: focusCounterRef.current })
  }, [])

  const applyLayerSwitch = useCallback(
    (layerId: MapLayerId) => {
      if (!layersData) return
      const target = layersData.layers.find((l) => l.id === layerId)
      if (!target) return
      setActiveLayerId(target.id)
      setActiveCategoryId(target.categoryId)
      setActiveEraId(target.eras?.[0]?.id ?? null)
      setOverlays(buildOverlaysForLayer(target.defaultOverlays))
      onLayerChange?.(target.id)
    },
    [layersData, onLayerChange]
  )

  const handleSelectCategory = useCallback(
    (categoryId: MapCategoryId) => {
      if (!layersData) return
      setActiveCategoryId(categoryId)
      const cat = layersData.categories.find((c) => c.id === categoryId)
      if (cat && !cat.layerIds.includes(activeLayerId) && cat.layerIds[0]) {
        applyLayerSwitch(cat.layerIds[0])
      }
    },
    [layersData, activeLayerId, applyLayerSwitch]
  )

  const handleToggleOverlay = useCallback((overlayId: MapOverlayId) => {
    setOverlays((prev) => ({ ...prev, [overlayId]: !prev[overlayId] }))
  }, [])

  // Build quiz deck when quiz mode starts or category changes
  const initQuizDeck = useCallback(
    (category: string) => {
      if (!layersData) return
      const filtered =
        category === 'সব বিষয়'
          ? layersData.quizBank
          : layersData.quizBank.filter((q) => q.categoryBn === category)
      setQuizDeck(shuffleItems(filtered))
      setQuizIndex(0)
      setQuizStatus('answering')
      setQuizGuessedId(null)
      setQuizHintVisible(false)
    },
    [layersData]
  )

  const handleToggleQuizMode = useCallback(() => {
    setQuizMode((prev) => {
      const next = !prev
      if (next) {
        setMobileSheetOpen(false)
        setSelection(null)
        initQuizDeck(quizCategory)
      }
      return next
    })
  }, [initQuizDeck, quizCategory])

  const handleSelectQuizCategory = useCallback(
    (cat: string) => {
      setQuizCategory(cat)
      initQuizDeck(cat)
    },
    [initQuizDeck]
  )

  const handleRestartQuiz = useCallback(() => {
    setQuizScore(0)
    setQuizAttempted(0)
    setQuizStreak(0)
    initQuizDeck(quizCategory)
  }, [initQuizDeck, quizCategory])

  const currentQuizQuestion = quizDeck[quizIndex] ?? null

  const handleNextQuizQuestion = useCallback(() => {
    if (quizDeck.length === 0) return
    if (quizIndex + 1 >= quizDeck.length) {
      setQuizDeck((prev) => shuffleItems(prev))
      setQuizIndex(0)
    } else {
      setQuizIndex((prev) => prev + 1)
    }
    setQuizStatus('answering')
    setQuizGuessedId(null)
    setQuizHintVisible(false)
  }, [quizDeck.length, quizIndex])

  const handleDistrictTap = useCallback(
    (districtId: string, focus = false) => {
      if (quizMode && currentQuizQuestion) {
        if (quizStatus !== 'answering') return
        const isCorrect = currentQuizQuestion.targetDistrictIds.includes(districtId)
        setQuizGuessedId(districtId)
        setQuizStatus(isCorrect ? 'correct' : 'wrong')
        setQuizAttempted((n) => n + 1)
        if (isCorrect) {
          setQuizScore((n) => n + 1)
          setQuizStreak((s) => {
            const next = s + 1
            setQuizBestStreak((best) => Math.max(best, next))
            return next
          })
        } else {
          setQuizStreak(0)
          const firstTarget = districtById.get(
            currentQuizQuestion.targetDistrictIds[0]
          )
          if (firstTarget) {
            triggerFocus(firstTarget.centroid[0], firstTarget.centroid[1], 1.85)
          }
        }
        return
      }

      setHighlightedUpazilaBn(null)
      setSelection({ type: 'district', districtId })
      if (focus) {
        const dist = districtById.get(districtId)
        if (dist) triggerFocus(dist.centroid[0], dist.centroid[1], 2.45)
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileSheetOpen(true)
      }
    },
    [quizMode, currentQuizQuestion, quizStatus, districtById, triggerFocus]
  )

  const handleMarkerTap = useCallback(
    (marker: MapMarker, focus = false) => {
      if (quizMode) return
      setHighlightedUpazilaBn(null)
      setSelection({ type: 'marker', marker })
      if (focus && geometry) {
        const [x, y] = projectLonLat(marker.lon, marker.lat, geometry.projection)
        triggerFocus(x, y, 2.6)
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileSheetOpen(true)
      }
    },
    [quizMode, geometry, triggerFocus]
  )

  const handleRiverTap = useCallback(
    (river: MapRiverPath) => {
      if (quizMode) return
      setHighlightedUpazilaBn(null)
      setSelection({ type: 'river', river })
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileSheetOpen(true)
      }
    },
    [quizMode]
  )

  const handlePickSearchHit = useCallback(
    (hit: MapSearchHit) => {
      if (quizMode) setQuizMode(false)
      if (hit.kind === 'district') {
        setHighlightedUpazilaBn(null)
        setSelection({ type: 'district', districtId: hit.districtId })
        const dist = districtById.get(hit.districtId)
        if (dist) triggerFocus(dist.centroid[0], dist.centroid[1], 2.55)
      } else if (hit.kind === 'upazila') {
        setHighlightedUpazilaBn(hit.upazilaNameBn)
        setSelection({ type: 'district', districtId: hit.districtId })
        const dist = districtById.get(hit.districtId)
        if (dist) triggerFocus(dist.centroid[0], dist.centroid[1], 2.55)
      } else if (hit.kind === 'marker') {
        setHighlightedUpazilaBn(null)
        setSelection({ type: 'marker', marker: hit.marker })
        if (geometry) {
          const [x, y] = projectLonLat(
            hit.marker.lon,
            hit.marker.lat,
            geometry.projection
          )
          triggerFocus(x, y, 2.75)
        }
      } else if (hit.kind === 'river') {
        setHighlightedUpazilaBn(null)
        setOverlays((prev) => ({ ...prev, rivers: true }))
        setSelection({ type: 'river', river: hit.river })
        if (geometry && hit.river.points.length > 0) {
          const midPt = hit.river.points[Math.floor(hit.river.points.length / 2)]
          const [x, y] = projectLonLat(midPt[0], midPt[1], geometry.projection)
          triggerFocus(x, y, 1.95)
        }
      }

      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileSheetOpen(true)
      }
    },
    [quizMode, districtById, geometry, triggerFocus]
  )

  const handleFocusDistrict = useCallback(
    (district: DistrictGeo) => {
      triggerFocus(district.centroid[0], district.centroid[1], 2.55)
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileSheetOpen(false)
      }
    },
    [triggerFocus]
  )

  // Register Android hardware Back button handler cleanly
  const backStateRef = useRef({
    mobileSheetOpen,
    quizMode,
    hasSelection: Boolean(selection),
  })
  backStateRef.current = {
    mobileSheetOpen,
    quizMode,
    hasSelection: Boolean(selection),
  }

  useEffect(() => {
    if (!onRegisterBackHandler) return
    const handler = (): boolean => {
      if (backStateRef.current.mobileSheetOpen) {
        setMobileSheetOpen(false)
        return true
      }
      if (backStateRef.current.quizMode) {
        setQuizMode(false)
        return true
      }
      if (backStateRef.current.hasSelection) {
        setSelection(null)
        setHighlightedUpazilaBn(null)
        return true
      }
      return false
    }
    onRegisterBackHandler(handler)
    return () => {
      onRegisterBackHandler(null)
    }
  }, [onRegisterBackHandler])

  const quizHighlight: MapQuizHighlightState | null = useMemo(() => {
    if (!quizMode || !currentQuizQuestion) return null
    return {
      active: true,
      status: quizStatus,
      guessedDistrictId: quizGuessedId,
      targetDistrictIds: currentQuizQuestion.targetDistrictIds,
    }
  }, [quizMode, currentQuizQuestion, quizStatus, quizGuessedId])

  const handleRetryLoad = () => {
    clearMapLoaderCache()
    setReloadNonce((n) => n + 1)
  }

  // Loading Skeleton
  if (loading) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="editorial-card rounded-2xl p-3.5 space-y-2.5">
          <div className="flex gap-2 overflow-hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-8 w-28 rounded-xl bg-[var(--paper-recessed)]"
              />
            ))}
          </div>
          <div className="flex gap-2 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-6 w-24 rounded-full bg-[var(--paper-recessed)]"
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-7 xl:col-span-8 h-[62vh] min-h-[420px] rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/70 flex flex-col items-center justify-center gap-2 text-[var(--ink-muted)]">
            <MapIcon className="h-9 w-9 opacity-45" />
            <span className="text-xs font-semibold">
              বাংলাদেশের ইন্টারেক্টিভ মানচিত্র লোড হচ্ছে...
            </span>
          </div>
          <div className="hidden lg:block lg:col-span-5 xl:col-span-4 h-[62vh] min-h-[420px] editorial-card rounded-2xl p-4 space-y-3">
            <div className="h-5 w-44 rounded-lg bg-[var(--paper-recessed)]" />
            <div className="h-16 rounded-xl bg-[var(--paper-recessed)]" />
            <div className="h-28 rounded-xl bg-[var(--paper-recessed)]" />
            <div className="h-32 rounded-xl bg-[var(--paper-recessed)]" />
          </div>
        </div>
      </div>
    )
  }

  // Error State with Retry
  if (loadError || !geometry || !layersData || !activeLayer) {
    return (
      <div className="editorial-card rounded-2xl p-6 sm:p-8 text-center max-w-lg mx-auto my-8 space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-[var(--ink-primary)]">
          মানচিত্র লোড করা যায়নি
        </h2>
        <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
          {loadError || 'মানচিত্রের ডেটা পাওয়া যায়নি। দয়া করে আবার চেষ্টা করুন।'}
        </p>
        <button
          type="button"
          onClick={handleRetryLoad}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-600 cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          <span>পুনরায় চেষ্টা করুন</span>
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Top Layer & Category Control Bar */}
      <MapLayerSelector
        geometry={geometry}
        layersData={layersData}
        activeCategoryId={activeCategoryId}
        activeLayerId={activeLayer.id}
        overlays={overlays}
        quizMode={quizMode}
        onSelectCategory={handleSelectCategory}
        onSelectLayer={applyLayerSwitch}
        onToggleOverlay={handleToggleOverlay}
        onToggleQuizMode={handleToggleQuizMode}
        onPickSearchHit={handlePickSearchHit}
      />

      {/* Mobile Compact Quiz Card (above map so map remains fully tappable!) */}
      {quizMode && (
        <div className="lg:hidden">
          <MapQuizPanel
            quizBank={layersData.quizBank}
            districts={geometry.districts}
            selectedCategory={quizCategory}
            currentQuestion={currentQuizQuestion}
            questionIndex={quizIndex}
            totalInPool={quizDeck.length}
            status={quizStatus}
            guessedDistrictId={quizGuessedId}
            hintVisible={quizHintVisible}
            score={quizScore}
            attempted={quizAttempted}
            streak={quizStreak}
            bestStreak={quizBestStreak}
            onSelectCategory={handleSelectQuizCategory}
            onRevealHint={() => setQuizHintVisible(true)}
            onNextQuestion={handleNextQuizQuestion}
            onRestartQuiz={handleRestartQuiz}
            onSwitchToRecommendedLayer={(layerId) => {
              setQuizMode(false)
              applyLayerSwitch(layerId)
            }}
            onExitQuiz={() => setQuizMode(false)}
          />
        </div>
      )}

      {/* Main Responsive Map + Side Inspector / Quiz Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <div className="lg:col-span-7 xl:col-span-8">
          <BangladeshMapCanvas
            geometry={geometry}
            layersData={layersData}
            activeLayer={activeLayer}
            activeEraId={activeEra?.id ?? null}
            overlays={overlays}
            selection={selection}
            theme={theme}
            quizHighlight={quizHighlight}
            focusTarget={focusTarget}
            onSelectEra={setActiveEraId}
            onSelectDistrict={(id) => handleDistrictTap(id, false)}
            onSelectMarker={(mk) => handleMarkerTap(mk, false)}
            onSelectRiver={handleRiverTap}
            onClearSelection={() => {
              setSelection(null)
              setHighlightedUpazilaBn(null)
            }}
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          {quizMode ? (
            <div className="hidden lg:block sticky top-20">
              <MapQuizPanel
                quizBank={layersData.quizBank}
                districts={geometry.districts}
                selectedCategory={quizCategory}
                currentQuestion={currentQuizQuestion}
                questionIndex={quizIndex}
                totalInPool={quizDeck.length}
                status={quizStatus}
                guessedDistrictId={quizGuessedId}
                hintVisible={quizHintVisible}
                score={quizScore}
                attempted={quizAttempted}
                streak={quizStreak}
                bestStreak={quizBestStreak}
                onSelectCategory={handleSelectQuizCategory}
                onRevealHint={() => setQuizHintVisible(true)}
                onNextQuestion={handleNextQuizQuestion}
                onRestartQuiz={handleRestartQuiz}
                onSwitchToRecommendedLayer={(layerId) => {
                  setQuizMode(false)
                  applyLayerSwitch(layerId)
                }}
                onExitQuiz={() => setQuizMode(false)}
              />
            </div>
          ) : (
            <MapDetailPanel
              geometry={geometry}
              layersData={layersData}
              activeLayer={activeLayer}
              activeEra={activeEra}
              selection={selection}
              highlightedUpazilaBn={highlightedUpazilaBn}
              allQuestions={allQuestions}
              theme={theme}
              mobileOpen={mobileSheetOpen}
              onMobileOpenChange={setMobileSheetOpen}
              onSelectDistrict={handleDistrictTap}
              onSelectMarker={handleMarkerTap}
              onClearSelection={() => {
                setSelection(null)
                setHighlightedUpazilaBn(null)
              }}
              onFocusDistrict={handleFocusDistrict}
            />
          )}
        </div>
      </div>
    </div>
  )
}
