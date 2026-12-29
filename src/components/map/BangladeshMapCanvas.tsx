import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react'
import type {
  BangladeshGeometryData,
  BangladeshLayersData,
  DistrictGeo,
  DistrictLayerDatum,
  MapLayerSpec,
  MapMarker,
  MapMarkerIcon,
  MapOverlayId,
  MapRiverPath,
} from '../../types/map'
import { pointsToSvgPath, projectLonLat } from '../../lib/mapProjection'

export type MapSelection =
  | { type: 'district'; districtId: string }
  | { type: 'marker'; marker: MapMarker }
  | { type: 'river'; river: MapRiverPath }
  | null

export interface MapQuizHighlightState {
  active: boolean
  status: 'answering' | 'correct' | 'wrong'
  guessedDistrictId: string | null
  targetDistrictIds: string[]
}

export interface MapFocusTarget {
  x: number
  y: number
  zoom?: number
  key: number
}

interface BangladeshMapCanvasProps {
  geometry: BangladeshGeometryData
  layersData: BangladeshLayersData
  activeLayer: MapLayerSpec
  activeEraId: string | null
  overlays: Record<MapOverlayId, boolean>
  selection: MapSelection
  theme: 'light' | 'dark'
  quizHighlight?: MapQuizHighlightState | null
  focusTarget?: MapFocusTarget | null
  onSelectEra: (eraId: string) => void
  onSelectDistrict: (districtId: string) => void
  onSelectMarker: (marker: MapMarker) => void
  onSelectRiver: (river: MapRiverPath) => void
  onClearSelection: () => void
}

interface ViewTransform {
  scale: number
  tx: number
  ty: number
}

const MIN_SCALE = 0.92
const MAX_SCALE = 5.5

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function parseViewBox(viewBox: string): { x: number; y: number; w: number; h: number } {
  const parts = viewBox.trim().split(/\s+/).map(Number)
  if (parts.length === 4 && parts.every(Number.isFinite)) {
    return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] }
  }
  return { x: 0, y: 0, w: 760, h: 1000 }
}

function getMarkerGlyph(icon: MapMarkerIcon): string {
  switch (icon) {
    case 'capital':
      return '★'
    case 'port':
      return '⚓'
    case 'river':
      return '≈'
    case 'heritage':
      return '❖'
    case 'forest':
      return '♣'
    case 'university':
      return '◈'
    case 'energy':
      return '⚡'
    case 'border':
      return '⚑'
    case 'sector':
      return '৭১'
    case 'ethnic':
      return '◉'
    case 'disaster':
      return '▲'
    case 'city':
    default:
      return '●'
  }
}

export function BangladeshMapCanvas({
  geometry,
  layersData,
  activeLayer,
  activeEraId,
  overlays,
  selection,
  theme,
  quizHighlight,
  focusTarget,
  onSelectEra,
  onSelectDistrict,
  onSelectMarker,
  onSelectRiver,
  onClearSelection,
}: BangladeshMapCanvasProps) {
  const vb = useMemo(() => parseViewBox(geometry.viewBox), [geometry.viewBox])
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const [transform, setTransform] = useState<ViewTransform>({ scale: 1, tx: 0, ty: 0 })
  const transformRef = useRef<ViewTransform>(transform)
  transformRef.current = transform

  const [isInteracting, setIsInteracting] = useState(false)
  const [hoveredDistrictId, setHoveredDistrictId] = useState<string | null>(null)
  const [hoveredRiverId, setHoveredRiverId] = useState<string | null>(null)
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null)
  const [mobileLegendOpen, setMobileLegendOpen] = useState(false)
  const [compactHeight, setCompactHeight] = useState(false)

  // Multi-pointer tracking for mouse drag & touch pinch-zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragOriginRef = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const pinchStateRef = useRef<{
    dist: number
    midClientX: number
    midClientY: number
  } | null>(null)

  const clampTransform = useCallback(
    (next: ViewTransform): ViewTransform => {
      const s = clamp(next.scale, MIN_SCALE, MAX_SCALE)
      const marginX = vb.w * 0.42
      const marginY = vb.h * 0.42
      const minTx = vb.w - vb.w * s - marginX
      const maxTx = marginX
      const minTy = vb.h - vb.h * s - marginY
      const maxTy = marginY
      return {
        scale: s,
        tx: clamp(next.tx, Math.min(minTx, maxTx), Math.max(minTx, maxTx)),
        ty: clamp(next.ty, Math.min(minTy, maxTy), Math.max(minTy, maxTy)),
      }
    },
    [vb.w, vb.h]
  )

  const clientToSvgCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number; unitsPerPx: number } => {
      const svg = svgRef.current
      if (!svg) return { x: vb.w / 2, y: vb.h / 2, unitsPerPx: 1 }
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: vb.w / 2, y: vb.h / 2, unitsPerPx: 1 }
      }
      const scaleX = rect.width / vb.w
      const scaleY = rect.height / vb.h
      const fitScale = Math.min(scaleX, scaleY)
      const renderedW = vb.w * fitScale
      const renderedH = vb.h * fitScale
      const offsetX = rect.left + (rect.width - renderedW) / 2
      const offsetY = rect.top + (rect.height - renderedH) / 2
      const svgX = vb.x + (clientX - offsetX) / fitScale
      const svgY = vb.y + (clientY - offsetY) / fitScale
      return { x: svgX, y: svgY, unitsPerPx: 1 / fitScale }
    },
    [vb.x, vb.y, vb.w, vb.h]
  )

  // Non-passive wheel zoom centered on cursor
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16
      const { x: svgX, y: svgY } = clientToSvgCoords(e.clientX, e.clientY)
      setTransform((prev) => {
        const nextScale = clamp(prev.scale * factor, MIN_SCALE, MAX_SCALE)
        const ratio = nextScale / prev.scale
        return clampTransform({
          scale: nextScale,
          tx: svgX - (svgX - prev.tx) * ratio,
          ty: svgY - (svgY - prev.ty) * ratio,
        })
      })
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [clientToSvgCoords, clampTransform])

  // Auto-focus when search or panel requests focus on a district/marker
  useEffect(() => {
    if (!focusTarget) return
    const targetScale = clamp(focusTarget.zoom ?? 2.35, MIN_SCALE, MAX_SCALE)
    setIsInteracting(false)
    setTransform(
      clampTransform({
        scale: targetScale,
        tx: vb.w / 2 - focusTarget.x * targetScale,
        ty: vb.h / 2 - focusTarget.y * targetScale,
      })
    )
  }, [focusTarget, vb.w, vb.h, clampTransform])

  const zoomByCenter = useCallback(
    (factor: number) => {
      setIsInteracting(false)
      setTransform((prev) => {
        const nextScale = clamp(prev.scale * factor, MIN_SCALE, MAX_SCALE)
        const ratio = nextScale / prev.scale
        const cx = vb.w / 2
        const cy = vb.h / 2
        return clampTransform({
          scale: nextScale,
          tx: cx - (cx - prev.tx) * ratio,
          ty: cy - (cy - prev.ty) * ratio,
        })
      })
    },
    [vb.w, vb.h, clampTransform]
  )

  const resetView = useCallback(() => {
    setIsInteracting(false)
    setTransform({ scale: 1, tx: 0, ty: 0 })
  }, [])

  // Pointer handlers for mouse drag & two-finger touch pinch-zoom
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 1) {
      dragOriginRef.current = { x: e.clientX, y: e.clientY, moved: false }
      pinchStateRef.current = null
    } else if (pointersRef.current.size === 2) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Ignore capture failures on synthetic/unsupported pointers
      }
      const pts = Array.from(pointersRef.current.values())
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      pinchStateRef.current = {
        dist: Math.max(dist, 1),
        midClientX: (pts[0].x + pts[1].x) / 2,
        midClientY: (pts[0].y + pts[1].y) / 2,
      }
      if (dragOriginRef.current) dragOriginRef.current.moved = true
      setIsInteracting(true)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const prevPt = pointersRef.current.get(e.pointerId)
    if (!prevPt) return
    const nextPt = { x: e.clientX, y: e.clientY }
    pointersRef.current.set(e.pointerId, nextPt)

    if (pointersRef.current.size === 1) {
      const dxPx = nextPt.x - prevPt.x
      const dyPx = nextPt.y - prevPt.y
      const origin = dragOriginRef.current
      if (origin && !origin.moved) {
        const totalDist = Math.hypot(nextPt.x - origin.x, nextPt.y - origin.y)
        if (totalDist > 6) {
          origin.moved = true
          setIsInteracting(true)
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // Ignore capture errors
          }
        } else {
          return
        }
      }
      const { unitsPerPx } = clientToSvgCoords(nextPt.x, nextPt.y)
      setTransform((prev) =>
        clampTransform({
          scale: prev.scale,
          tx: prev.tx + dxPx * unitsPerPx,
          ty: prev.ty + dyPx * unitsPerPx,
        })
      )
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values())
      const dist = Math.max(Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), 1)
      const midX = (pts[0].x + pts[1].x) / 2
      const midY = (pts[0].y + pts[1].y) / 2
      const prevPinch = pinchStateRef.current
      if (prevPinch) {
        const factor = dist / prevPinch.dist
        const prevSvgMid = clientToSvgCoords(prevPinch.midClientX, prevPinch.midClientY)
        const nextSvgMid = clientToSvgCoords(midX, midY)
        setTransform((prev) => {
          const nextScale = clamp(prev.scale * factor, MIN_SCALE, MAX_SCALE)
          const ratio = nextScale / prev.scale
          return clampTransform({
            scale: nextScale,
            tx: nextSvgMid.x - (prevSvgMid.x - prev.tx) * ratio,
            ty: nextSvgMid.y - (prevSvgMid.y - prev.ty) * ratio,
          })
        })
      }
      pinchStateRef.current = { dist, midClientX: midX, midClientY: midY }
    }
  }

  const handlePointerUpOrCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) {
      pinchStateRef.current = null
    }
    if (pointersRef.current.size === 0) {
      setIsInteracting(false)
      // Delay clearing dragOrigin slightly so onClick can check moved flag
      window.setTimeout(() => {
        dragOriginRef.current = null
      }, 30)
    }
  }

  const wasDragged = () => Boolean(dragOriginRef.current?.moved)

  // Lookup maps
  const divisionById = useMemo(
    () => new Map(geometry.divisions.map((d) => [d.id, d])),
    [geometry.divisions]
  )

  const districtById = useMemo(
    () => new Map(geometry.districts.map((d) => [d.id, d])),
    [geometry.districts]
  )

  const activeEra = useMemo(() => {
    if (!activeLayer.eras || activeLayer.eras.length === 0) return null
    return activeLayer.eras.find((e) => e.id === activeEraId) ?? activeLayer.eras[0]
  }, [activeLayer.eras, activeEraId])

  const activeDistrictData = useMemo<Record<string, DistrictLayerDatum>>(() => {
    if (activeLayer.visualType === 'timeline' && activeEra) {
      return { ...activeLayer.districtValues, ...activeEra.districtGroups }
    }
    return activeLayer.districtValues
  }, [activeLayer, activeEra])

  const showRivers = Boolean(overlays.rivers) || activeLayer.id === 'rivers'
  const showBorders = Boolean(overlays.borders) || activeLayer.id === 'borders'
  const showPorts = Boolean(overlays.ports)
  const showSectors = Boolean(overlays.sectors_1971)
  const showLabels = Boolean(overlays.labels)

  // Border country memberships per district for overlay highlight
  const borderMembership = useMemo(() => {
    const map = new Map<string, ('india' | 'myanmar' | 'bay_of_bengal')[]>()
    for (const seg of layersData.borders) {
      for (const distId of seg.districtIds) {
        const list = map.get(distId) ?? []
        if (!list.includes(seg.country)) list.push(seg.country)
        map.set(distId, list)
      }
    }
    return map
  }, [layersData.borders])

  // Projected rivers
  const projectedRivers = useMemo(() => {
    if (!showRivers) return []
    return layersData.rivers
      .map((river) => ({
        river,
        d: pointsToSvgPath(river.points, geometry.projection),
      }))
      .filter((item) => Boolean(item.d))
  }, [showRivers, layersData.rivers, geometry.projection])

  // Combined visible markers (deduplicated by id, projected to SVG coords)
  const visibleMarkers = useMemo(() => {
    if (quizHighlight?.active) return []
    const byId = new Map<string, MapMarker>()

    for (const m of activeLayer.markers) {
      if (activeEra) {
        const eraMatches =
          !m.eraId ||
          m.eraId === activeEra.id ||
          activeEra.capitalMarkerIds.includes(m.id)
        if (!eraMatches) continue
      }
      byId.set(m.id, m)
    }

    if (showPorts) {
      for (const m of layersData.portMarkers) {
        if (!byId.has(m.id)) byId.set(m.id, m)
      }
    }

    if (showSectors) {
      for (const m of layersData.sectorMarkers) {
        if (!byId.has(m.id)) byId.set(m.id, m)
      }
    }

    // Ensure a searched/selected marker is always visible on the map
    if (selection?.type === 'marker' && !byId.has(selection.marker.id)) {
      byId.set(selection.marker.id, selection.marker)
    }

    return Array.from(byId.values()).map((marker) => {
      const [x, y] = projectLonLat(marker.lon, marker.lat, geometry.projection)
      return { marker, x, y }
    })
  }, [
    quizHighlight?.active,
    activeLayer.markers,
    activeEra,
    showPorts,
    showSectors,
    layersData.portMarkers,
    layersData.sectorMarkers,
    selection,
    geometry.projection,
  ])

  const selectedDistrictId =
    selection?.type === 'district' ? selection.districtId : null
  const selectedMarkerId =
    selection?.type === 'marker' ? selection.marker.id : null
  const selectedRiverId =
    selection?.type === 'river' ? selection.river.id : null

  const getDistrictFill = (district: DistrictGeo): string => {
    if (quizHighlight?.active) {
      const isTarget = quizHighlight.targetDistrictIds.includes(district.id)
      const isGuessed = quizHighlight.guessedDistrictId === district.id
      if (quizHighlight.status === 'correct' && isTarget) {
        return theme === 'dark' ? '#10b981' : '#059669'
      }
      if (quizHighlight.status === 'wrong') {
        if (isGuessed) return theme === 'dark' ? '#f43f5e' : '#e11d48'
        if (isTarget) return theme === 'dark' ? '#10b981' : '#10b981'
      }
      // Subtle neutral tint during quiz answering so district colors don't leak answers
      const div = divisionById.get(district.divisionId)
      if (hoveredDistrictId === district.id) {
        return theme === 'dark' ? '#334155' : '#e2e8f0'
      }
      if (div) {
        return theme === 'dark' ? '#242c3c' : '#efe9dc'
      }
      return theme === 'dark' ? '#242c3c' : '#efe9dc'
    }

    const datum = activeDistrictData[district.id]
    if (datum) {
      return theme === 'dark' ? datum.darkColor || datum.color : datum.color
    }
    const div = divisionById.get(district.divisionId)
    if (div) {
      return theme === 'dark' ? div.darkColor : div.color
    }
    return theme === 'dark' ? '#334155' : '#d6d3d1'
  }

  const hoveredDistrict = hoveredDistrictId
    ? districtById.get(hoveredDistrictId) ?? null
    : null
  const hoveredDatum = hoveredDistrictId
    ? activeDistrictData[hoveredDistrictId] ?? null
    : null
  const hoveredRiver = hoveredRiverId
    ? layersData.rivers.find((r) => r.id === hoveredRiverId) ?? null
    : null
  const hoveredMarker = hoveredMarkerId
    ? visibleMarkers.find((item) => item.marker.id === hoveredMarkerId)?.marker ?? null
    : null

  const labelStrokeColor = theme === 'dark' ? '#0f172a' : '#faf8f4'
  const labelTextColor = theme === 'dark' ? '#f8fafc' : '#1c1917'
  const invMarkerScale = 1 / Math.pow(transform.scale, 0.55)
  const invLabelScale = 1 / Math.pow(transform.scale, 0.72)

  // Target centroids for quiz pulsing highlight
  const quizRevealDistricts = useMemo(() => {
    if (!quizHighlight?.active || quizHighlight.status === 'answering') return []
    return quizHighlight.targetDistrictIds
      .map((id) => districtById.get(id))
      .filter((d): d is DistrictGeo => Boolean(d))
  }, [quizHighlight, districtById])

  const canvasBgStyle =
    theme === 'dark'
      ? {
          background:
            'radial-gradient(circle at 30% 20%, #152236 0%, #0f1726 55%, #0a1929 100%)',
        }
      : {
          background:
            'radial-gradient(circle at 30% 20%, #f7f4ec 0%, #eef5f7 62%, #dff0f8 100%)',
        }

  return (
    <div
      ref={containerRef}
      style={canvasBgStyle}
      className={`relative overflow-hidden rounded-2xl border border-[var(--paper-border)] shadow-sm select-none ${
        compactHeight
          ? 'h-[54vh] min-h-[360px] lg:h-[640px]'
          : 'h-[62vh] min-h-[420px] sm:h-[68vh] lg:h-[calc(100vh-14.5rem)] lg:min-h-[580px] lg:max-h-[820px]'
      }`}
    >
      {/* Top-Left Active Layer / Quiz Badge */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex flex-col gap-1.5 max-w-[74%] sm:max-w-[65%]">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/90 backdrop-blur-md px-2.5 py-1.5 shadow-sm">
          <Compass className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <div className="min-w-0 leading-tight">
            <div className="text-xs sm:text-[13px] font-bold text-[var(--ink-primary)] truncate">
              {quizHighlight?.active ? 'ম্যাপ কুইজ মোড — জেলায় ট্যাপ করুন' : activeLayer.titleBn}
            </div>
            {!quizHighlight?.active && (
              <div className="hidden sm:block text-[10.5px] text-[var(--ink-muted)] truncate">
                {activeEra ? `${activeEra.labelBn} (${activeEra.periodBn})` : activeLayer.titleEn}
              </div>
            )}
          </div>
        </div>

        {/* Era Selector Pill Bar (when activeLayer.eras is present & not in quiz mode) */}
        {!quizHighlight?.active && activeLayer.eras && activeLayer.eras.length > 0 && (
          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/92 backdrop-blur-md p-1 shadow-sm max-w-full">
            {activeLayer.eras.map((era) => {
              const active = era.id === activeEra?.id
              return (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => onSelectEra(era.id)}
                  title={`${era.labelBn} · ${era.periodBn}`}
                  className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-600 text-white shadow-xs dark:bg-amber-500'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span>{era.labelBn}</span>
                  <span className="hidden md:inline opacity-80 font-normal ml-1 text-[10px]">
                    ({era.periodBn})
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Top-Right Zoom & Reset Controls */}
      <div className="absolute top-2.5 right-2.5 z-20 flex flex-col gap-1.5">
        <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/92 backdrop-blur-md shadow-sm divide-y divide-[var(--paper-border)]">
          <button
            type="button"
            onClick={() => zoomByCenter(1.3)}
            aria-label="জুম ইন"
            title="জুম ইন"
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomByCenter(1 / 1.3)}
            aria-label="জুম আউট"
            title="জুম আউট"
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="ম্যাপ রিসেট"
            title="রিসেট"
            className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCompactHeight((v) => !v)}
          aria-label="মানচিত্রের উচ্চতা পরিবর্তন"
          title="উচ্চতা পরিবর্তন"
          className="hidden sm:flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/92 backdrop-blur-md text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] shadow-sm cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        {transform.scale > 1.05 && (
          <div className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-card)]/88 px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
            {transform.scale.toFixed(1)}×
          </div>
        )}
      </div>

      {/* Desktop Hover Tooltip (Bottom-Center Top-Floated) */}
      {(hoveredDistrict || hoveredRiver || hoveredMarker) && (
        <div className="pointer-events-none hidden sm:flex absolute top-3 left-1/2 -translate-x-1/2 z-30 items-center gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/95 backdrop-blur-md px-3 py-1.5 shadow-md">
          {hoveredMarker ? (
            <>
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: hoveredMarker.color }}
              />
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                {hoveredMarker.titleBn}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                · {hoveredMarker.subtitleBn}
              </span>
            </>
          ) : hoveredRiver ? (
            <>
              <span className="h-2.5 w-2.5 rounded-full shrink-0 bg-sky-500" />
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                {hoveredRiver.nameBn} নদী
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                · {hoveredRiver.confluenceBn}
              </span>
            </>
          ) : hoveredDistrict ? (
            <>
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                {hoveredDistrict.nameBn}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                ({hoveredDistrict.nameEn})
              </span>
              {!quizHighlight?.active && hoveredDatum?.valueLabelBn && (
                <span className="rounded-md bg-[var(--paper-recessed)] px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  {hoveredDatum.valueLabelBn}
                </span>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Main Interactive SVG */}
      <svg
        ref={svgRef}
        viewBox={geometry.viewBox}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="বাংলাদেশের ইন্টারেক্টিভ মানচিত্র"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onClick={(e) => {
          if (wasDragged()) return
          if (e.target === svgRef.current && !quizHighlight?.active) {
            onClearSelection()
          }
        }}
        className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
      >
        <defs>
          <filter id="bd-map-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow
              dx="0"
              dy="4"
              stdDeviation="6"
              floodColor={theme === 'dark' ? '#000000' : '#0f172a'}
              floodOpacity={theme === 'dark' ? '0.45' : '0.14'}
            />
          </filter>
        </defs>

        <g
          style={{
            transform: `translate(${transform.tx}px, ${transform.ty}px) scale(${transform.scale})`,
            transformOrigin: '0 0',
            transition: isInteracting
              ? 'none'
              : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Subtle Bay of Bengal & Neighboring Context Labels */}
          <g className="pointer-events-none select-none">
            <text
              x={vb.w * 0.42}
              y={vb.h * 0.945}
              textAnchor="middle"
              fontSize={16 * invLabelScale}
              fontWeight={600}
              letterSpacing="0.12em"
              fill={theme === 'dark' ? 'rgba(125,211,252,0.45)' : 'rgba(3,105,161,0.48)'}
            >
              বঙ্গোপসাগর (BAY OF BENGAL)
            </text>
            {showBorders && (
              <>
                <text
                  x={52}
                  y={420}
                  textAnchor="middle"
                  transform="rotate(-90 52 420)"
                  fontSize={13 * invLabelScale}
                  fontWeight={700}
                  fill={theme === 'dark' ? 'rgba(110,231,183,0.75)' : 'rgba(4,120,87,0.78)'}
                >
                  ← ভারত (পশ্চিমবঙ্গ · ৪,১৫৬ কিমি)
                </text>
                <text
                  x={vb.w * 0.48}
                  y={36}
                  textAnchor="middle"
                  fontSize={12.5 * invLabelScale}
                  fontWeight={700}
                  fill={theme === 'dark' ? 'rgba(110,231,183,0.75)' : 'rgba(4,120,87,0.78)'}
                >
                  ভারত (আসাম · মেঘালয় · পশ্চিমবঙ্গ)
                </text>
                <text
                  x={vb.w - 38}
                  y={410}
                  textAnchor="middle"
                  transform={`rotate(90 ${vb.w - 38} 410)`}
                  fontSize={12.5 * invLabelScale}
                  fontWeight={700}
                  fill={theme === 'dark' ? 'rgba(110,231,183,0.75)' : 'rgba(4,120,87,0.78)'}
                >
                  ভারত (ত্রিপুরা · মিজোরাম) →
                </text>
                <text
                  x={vb.w - 58}
                  y={845}
                  textAnchor="middle"
                  fontSize={12.5 * invLabelScale}
                  fontWeight={700}
                  fill={theme === 'dark' ? 'rgba(251,191,36,0.9)' : 'rgba(180,83,9,0.9)'}
                >
                  মিয়ানমার (২৭১ কিমি)
                </text>
              </>
            )}
          </g>

          {/* 64 District Polygons */}
          <g filter="url(#bd-map-shadow)">
            {geometry.districts.map((district) => {
              const isSelected = selectedDistrictId === district.id
              const isHovered = hoveredDistrictId === district.id
              const fill = getDistrictFill(district)

              const countries = showBorders ? borderMembership.get(district.id) : undefined
              const hasIndia = countries?.includes('india')
              const hasMyanmar = countries?.includes('myanmar')
              const hasBay = countries?.includes('bay_of_bengal')

              let strokeColor =
                theme === 'dark' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.9)'
              let strokeW = 1.05 / Math.sqrt(transform.scale)

              if (showBorders && countries && countries.length > 0 && !quizHighlight?.active) {
                if (hasIndia && hasMyanmar) {
                  strokeColor = '#f59e0b'
                  strokeW = 2.4 / Math.sqrt(transform.scale)
                } else if (hasMyanmar) {
                  strokeColor = '#ea580c'
                  strokeW = 1.9 / Math.sqrt(transform.scale)
                } else if (hasIndia) {
                  strokeColor = '#059669'
                  strokeW = 1.6 / Math.sqrt(transform.scale)
                } else if (hasBay) {
                  strokeColor = '#0284c7'
                  strokeW = 1.6 / Math.sqrt(transform.scale)
                }
              }

              if (isHovered) {
                strokeColor = theme === 'dark' ? '#f8fafc' : '#0f172a'
                strokeW = 2.2 / Math.sqrt(transform.scale)
              }
              if (isSelected) {
                strokeColor = theme === 'dark' ? '#fbbf24' : '#0f766e'
                strokeW = 2.8 / Math.sqrt(transform.scale)
              }
              if (
                quizHighlight?.active &&
                quizHighlight.status !== 'answering' &&
                quizHighlight.targetDistrictIds.includes(district.id)
              ) {
                strokeColor = '#fef08a'
                strokeW = 3.0 / Math.sqrt(transform.scale)
              }

              return (
                <path
                  key={district.id}
                  d={district.svgPath}
                  fill={fill}
                  fillOpacity={isHovered ? 0.95 : 0.9}
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeLinejoin="round"
                  className="cursor-pointer transition-[fill,fill-opacity] duration-150"
                  onMouseEnter={() => setHoveredDistrictId(district.id)}
                  onMouseLeave={() =>
                    setHoveredDistrictId((prev) => (prev === district.id ? null : prev))
                  }
                  onClick={(e) => {
                    e.stopPropagation()
                    if (wasDragged()) return
                    onSelectDistrict(district.id)
                  }}
                >
                  <title>{`${district.nameBn} (${district.nameEn})`}</title>
                </path>
              )
            })}
          </g>

          {/* Rivers Overlay */}
          {showRivers && (
            <g>
              {projectedRivers.map(({ river, d }) => {
                const isSelected = selectedRiverId === river.id
                const isHovered = hoveredRiverId === river.id
                const baseW = Math.max(1.6, river.strokeWidth) / Math.pow(transform.scale, 0.45)
                return (
                  <g key={river.id} className="cursor-pointer">
                    {/* Outer luminous water halo */}
                    <path
                      d={d}
                      fill="none"
                      stroke={
                        isSelected
                          ? '#fef08a'
                          : theme === 'dark'
                            ? 'rgba(56, 189, 248, 0.35)'
                            : 'rgba(255, 255, 255, 0.72)'
                      }
                      strokeWidth={baseW + (isSelected ? 4.5 : 2.6) / Math.pow(transform.scale, 0.45)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                    {/* River core line */}
                    <path
                      d={d}
                      fill="none"
                      stroke={
                        isSelected
                          ? '#0284c7'
                          : isHovered
                            ? '#38bdf8'
                            : theme === 'dark'
                              ? '#38bdf8'
                              : '#0369a1'
                      }
                      strokeWidth={isSelected || isHovered ? baseW * 1.4 : baseW}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none transition-colors duration-150"
                    />
                    {/* Generous invisible hit path for mobile touch */}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(14, 16 / Math.sqrt(transform.scale))}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      onMouseEnter={() => setHoveredRiverId(river.id)}
                      onMouseLeave={() =>
                        setHoveredRiverId((prev) => (prev === river.id ? null : prev))
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        if (wasDragged()) return
                        if (quizHighlight?.active) return
                        onSelectRiver(river)
                      }}
                    >
                      <title>{`${river.nameBn} নদী (${river.nameEn})`}</title>
                    </path>
                  </g>
                )
              })}
            </g>
          )}

          {/* Labels Overlay (Smart Division vs District Zoom Disclosure) */}
          {showLabels && !quizHighlight?.active && (
            <g className="pointer-events-none select-none">
              {transform.scale < 1.6
                ? geometry.divisions.map((div) => (
                    <text
                      key={`div-lbl-${div.id}`}
                      x={div.center[0]}
                      y={div.center[1]}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={14.5 * invLabelScale}
                      fontWeight={700}
                      fill={labelTextColor}
                      stroke={labelStrokeColor}
                      strokeWidth={4 * invLabelScale}
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke' }}
                    >
                      {div.nameBn}
                    </text>
                  ))
                : geometry.districts.map((dist) => {
                    const isActive =
                      dist.id === selectedDistrictId || dist.id === hoveredDistrictId
                    return (
                      <text
                        key={`dist-lbl-${dist.id}`}
                        x={dist.centroid[0]}
                        y={dist.centroid[1]}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={(isActive ? 13 : 10.5) * invLabelScale}
                        fontWeight={isActive ? 800 : 600}
                        fill={
                          isActive
                            ? theme === 'dark'
                              ? '#fde047'
                              : '#0f766e'
                            : labelTextColor
                        }
                        stroke={labelStrokeColor}
                        strokeWidth={3.5 * invLabelScale}
                        strokeLinejoin="round"
                        style={{ paintOrder: 'stroke' }}
                      >
                        {dist.nameBn}
                      </text>
                    )
                  })}

              {/* Always show selected/hovered district label even at low zoom */}
              {transform.scale < 1.6 &&
                [selectedDistrictId, hoveredDistrictId]
                  .filter((id, idx, arr): id is string => Boolean(id) && arr.indexOf(id) === idx)
                  .map((id) => {
                    const dist = districtById.get(id)
                    if (!dist) return null
                    return (
                      <text
                        key={`focus-lbl-${dist.id}`}
                        x={dist.centroid[0]}
                        y={dist.centroid[1] - 10 * invLabelScale}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={13 * invLabelScale}
                        fontWeight={800}
                        fill={theme === 'dark' ? '#fde047' : '#0f766e'}
                        stroke={labelStrokeColor}
                        strokeWidth={4.2 * invLabelScale}
                        strokeLinejoin="round"
                        style={{ paintOrder: 'stroke' }}
                      >
                        {dist.nameBn}
                      </text>
                    )
                  })}
            </g>
          )}

          {/* Quiz Pulsing Target Highlight & Name Reveal */}
          {quizRevealDistricts.length > 0 && (
            <g className="pointer-events-none">
              {quizRevealDistricts.map((dist) => (
                <g key={`quiz-pulse-${dist.id}`} transform={`translate(${dist.centroid[0]}, ${dist.centroid[1]})`}>
                  <circle
                    r={10 * invMarkerScale}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={3 * invMarkerScale}
                  >
                    <animate
                      attributeName="r"
                      from={String(8 * invMarkerScale)}
                      to={String(32 * invMarkerScale)}
                      dur="1.25s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from="0.95"
                      to="0"
                      dur="1.25s"
                      repeatCount="indefinite"
                    />
                  </circle>
                  <text
                    y={-14 * invLabelScale}
                    textAnchor="middle"
                    fontSize={14 * invLabelScale}
                    fontWeight={800}
                    fill={theme === 'dark' ? '#a7f3d0' : '#065f46'}
                    stroke={labelStrokeColor}
                    strokeWidth={4.5 * invLabelScale}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  >
                    {dist.nameBn}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Clickable SVG Markers (Active Layer + Ports + 1971 Sectors) */}
          {visibleMarkers.length > 0 && (
            <g>
              {visibleMarkers.map(({ marker, x, y }) => {
                const isSelected = selectedMarkerId === marker.id
                const isHovered = hoveredMarkerId === marker.id
                const glyph = getMarkerGlyph(marker.icon)
                const isSector = marker.icon === 'sector'
                const r = (isSelected ? 11.5 : isHovered ? 10 : 8.5) * invMarkerScale
                const hitR = Math.max(15, 16 * invMarkerScale)

                return (
                  <g
                    key={marker.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredMarkerId(marker.id)}
                    onMouseLeave={() =>
                      setHoveredMarkerId((prev) => (prev === marker.id ? null : prev))
                    }
                    onClick={(e) => {
                      e.stopPropagation()
                      if (wasDragged()) return
                      onSelectMarker(marker)
                    }}
                  >
                    <title>{`${marker.titleBn} — ${marker.subtitleBn}`}</title>
                    {/* Generous invisible hit circle (r >= 15 for touch usability) */}
                    <circle r={hitR} fill="transparent" />

                    {/* Selected halo ring */}
                    {isSelected && (
                      <circle
                        r={r + 5 * invMarkerScale}
                        fill="none"
                        stroke={marker.color}
                        strokeWidth={2.5 * invMarkerScale}
                        opacity={0.7}
                      />
                    )}

                    {/* Visible pin circle */}
                    <circle
                      r={r}
                      fill={marker.color}
                      stroke={theme === 'dark' ? '#0f172a' : '#ffffff'}
                      strokeWidth={2.1 * invMarkerScale}
                    />

                    {/* Inner crisp glyph */}
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={(isSector ? 7.5 : 8.8) * invMarkerScale}
                      fontWeight={800}
                      fill="#ffffff"
                      className="pointer-events-none select-none"
                    >
                      {glyph}
                    </text>

                    {/* Marker label when selected, hovered, or deeply zoomed */}
                    {(isSelected || isHovered || transform.scale >= 2.2) && (
                      <text
                        y={r + 11 * invLabelScale}
                        textAnchor="middle"
                        fontSize={10.5 * invLabelScale}
                        fontWeight={700}
                        fill={labelTextColor}
                        stroke={labelStrokeColor}
                        strokeWidth={3.5 * invLabelScale}
                        strokeLinejoin="round"
                        style={{ paintOrder: 'stroke' }}
                        className="pointer-events-none select-none"
                      >
                        {marker.titleBn}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Floating Color Legend (Always readable on desktop, collapsible on mobile) */}
      {!quizHighlight?.active && activeLayer.legend.length > 0 && (
        <div className="absolute bottom-2.5 left-2.5 z-20 max-w-[82%] sm:max-w-[290px]">
          {/* Mobile toggle chip */}
          <button
            type="button"
            onClick={() => setMobileLegendOpen((v) => !v)}
            className="sm:hidden inline-flex items-center gap-1.5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/92 backdrop-blur-md px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-primary)] shadow-sm cursor-pointer"
          >
            <span className="flex items-center -space-x-1">
              {activeLayer.legend.slice(0, 4).map((item) => (
                <span
                  key={item.id}
                  className="h-2.5 w-2.5 rounded-full border border-white dark:border-slate-900"
                  style={{
                    backgroundColor:
                      theme === 'dark' ? item.darkColor || item.color : item.color,
                  }}
                />
              ))}
            </span>
            <span>লেজেন্ড</span>
            {mobileLegendOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            )}
          </button>

          {/* Legend body */}
          <div
            className={`${
              mobileLegendOpen ? 'mt-1.5 block' : 'hidden'
            } sm:block rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)]/92 backdrop-blur-md p-2.5 shadow-md`}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-bold text-[var(--ink-primary)] flex items-center gap-1">
                <Info className="h-3 w-3 text-teal-700 dark:text-teal-400" />
                {activeLayer.shortTitleBn} · রঙের অর্থ
              </span>
              {activeLayer.legend.length > 6 && (
                <span className="text-[10px] text-[var(--ink-muted)]">
                  {activeLayer.legend.length}টি ধাপ
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 max-h-36 overflow-y-auto pr-0.5">
              {activeLayer.legend.map((item) => (
                <div key={item.id} className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0 border border-black/15 dark:border-white/20"
                    style={{
                      backgroundColor:
                        theme === 'dark' ? item.darkColor || item.color : item.color,
                    }}
                  />
                  <span className="text-[10.5px] leading-tight text-[var(--ink-secondary)] truncate">
                    {item.labelBn}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Bottom-Right Gesture Hint on Desktop */}
      <div className="pointer-events-none hidden sm:block absolute bottom-2.5 right-2.5 z-10 rounded-lg border border-[var(--paper-border)]/70 bg-[var(--paper-card)]/75 backdrop-blur-sm px-2 py-1 text-[10.5px] text-[var(--ink-muted)]">
        স্ক্রল করে জুম · ড্র্যাগ করে সরান · জেলায় ক্লিক করুন
      </div>
    </div>
  )
}
