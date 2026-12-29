import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Anchor,
  Building2,
  Crosshair,
  Gamepad2,
  MapPin,
  Mountain,
  ScrollText,
  Search,
  Shield,
  Ship,
  Tag,
  Users,
  Waves,
  X,
} from 'lucide-react'
import type {
  BangladeshGeometryData,
  BangladeshLayersData,
  MapCategoryId,
  MapLayerId,
  MapMarker,
  MapOverlayId,
  MapRiverPath,
} from '../../types/map'

export type MapSearchHit =
  | {
      kind: 'district'
      id: string
      labelBn: string
      subLabelBn: string
      districtId: string
    }
  | {
      kind: 'upazila'
      id: string
      labelBn: string
      subLabelBn: string
      districtId: string
      upazilaNameBn: string
    }
  | {
      kind: 'marker'
      id: string
      labelBn: string
      subLabelBn: string
      marker: MapMarker
    }
  | {
      kind: 'river'
      id: string
      labelBn: string
      subLabelBn: string
      river: MapRiverPath
    }

interface MapLayerSelectorProps {
  geometry: BangladeshGeometryData
  layersData: BangladeshLayersData
  activeCategoryId: MapCategoryId
  activeLayerId: MapLayerId
  overlays: Record<MapOverlayId, boolean>
  quizMode: boolean
  onSelectCategory: (categoryId: MapCategoryId) => void
  onSelectLayer: (layerId: MapLayerId) => void
  onToggleOverlay: (overlayId: MapOverlayId) => void
  onToggleQuizMode: () => void
  onPickSearchHit: (hit: MapSearchHit) => void
}

const CATEGORY_META: Record<
  MapCategoryId,
  {
    icon: typeof Building2
    activeClass: string
    pillActiveClass: string
    dotClass: string
  }
> = {
  administration: {
    icon: Building2,
    activeClass:
      'bg-teal-700 text-white border-teal-700 shadow-sm dark:bg-teal-600 dark:border-teal-500',
    pillActiveClass:
      'bg-teal-700/12 text-teal-900 border-teal-600/45 dark:bg-teal-500/20 dark:text-teal-200 dark:border-teal-400/45',
    dotClass: 'bg-teal-600 dark:bg-teal-400',
  },
  history: {
    icon: ScrollText,
    activeClass:
      'bg-amber-700 text-white border-amber-700 shadow-sm dark:bg-amber-600 dark:border-amber-500',
    pillActiveClass:
      'bg-amber-600/12 text-amber-950 border-amber-600/45 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/45',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  geography: {
    icon: Mountain,
    activeClass:
      'bg-emerald-700 text-white border-emerald-700 shadow-sm dark:bg-emerald-600 dark:border-emerald-500',
    pillActiveClass:
      'bg-emerald-600/12 text-emerald-950 border-emerald-600/45 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/45',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
  economy: {
    icon: Ship,
    activeClass:
      'bg-sky-700 text-white border-sky-700 shadow-sm dark:bg-sky-600 dark:border-sky-500',
    pillActiveClass:
      'bg-sky-600/12 text-sky-950 border-sky-600/45 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/45',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
  },
  society: {
    icon: Users,
    activeClass:
      'bg-violet-700 text-white border-violet-700 shadow-sm dark:bg-violet-600 dark:border-violet-500',
    pillActiveClass:
      'bg-violet-600/12 text-violet-950 border-violet-600/45 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-400/45',
    dotClass: 'bg-violet-600 dark:bg-violet-400',
  },
}

const OVERLAY_CHIPS: {
  id: MapOverlayId
  labelBn: string
  icon: typeof Waves
  activeClass: string
}[] = [
  {
    id: 'rivers',
    labelBn: 'নদ-নদী',
    icon: Waves,
    activeClass:
      'bg-sky-600/15 text-sky-900 border-sky-500/50 dark:bg-sky-500/22 dark:text-sky-200 dark:border-sky-400/50',
  },
  {
    id: 'borders',
    labelBn: 'সীমান্ত',
    icon: Shield,
    activeClass:
      'bg-emerald-600/15 text-emerald-900 border-emerald-500/50 dark:bg-emerald-500/22 dark:text-emerald-200 dark:border-emerald-400/50',
  },
  {
    id: 'ports',
    labelBn: 'বন্দর',
    icon: Anchor,
    activeClass:
      'bg-indigo-600/15 text-indigo-900 border-indigo-500/50 dark:bg-indigo-500/22 dark:text-indigo-200 dark:border-indigo-400/50',
  },
  {
    id: 'sectors_1971',
    labelBn: '৭১ সেক্টর',
    icon: Crosshair,
    activeClass:
      'bg-rose-600/15 text-rose-900 border-rose-500/50 dark:bg-rose-500/22 dark:text-rose-200 dark:border-rose-400/50',
  },
  {
    id: 'labels',
    labelBn: 'নাম',
    icon: Tag,
    activeClass:
      'bg-amber-600/15 text-amber-950 border-amber-500/50 dark:bg-amber-500/22 dark:text-amber-200 dark:border-amber-400/50',
  },
]

export function MapLayerSelector({
  geometry,
  layersData,
  activeCategoryId,
  activeLayerId,
  overlays,
  quizMode,
  onSelectCategory,
  onSelectLayer,
  onToggleOverlay,
  onToggleQuizMode,
  onPickSearchHit,
}: MapLayerSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [highlightIdx, setHighlightIdx] = useState(0)
  const searchBoxRef = useRef<HTMLDivElement>(null)

  const divisionNameMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const div of geometry.divisions) {
      m.set(div.id, div.nameBn)
    }
    return m
  }, [geometry.divisions])

  const layerById = useMemo(() => {
    const m = new Map(layersData.layers.map((l) => [l.id, l]))
    return m
  }, [layersData.layers])

  const activeCategory = useMemo(
    () =>
      layersData.categories.find((c) => c.id === activeCategoryId) ??
      layersData.categories[0],
    [layersData.categories, activeCategoryId]
  )

  const activeCategoryLayers = useMemo(() => {
    if (!activeCategory) return []
    return activeCategory.layerIds
      .map((id) => layerById.get(id))
      .filter((l): l is NonNullable<typeof l> => Boolean(l))
  }, [activeCategory, layerById])

  const searchableMarkers = useMemo(() => {
    const map = new Map<string, MapMarker>()
    const activeLayer = layerById.get(activeLayerId)
    if (activeLayer) {
      for (const mk of activeLayer.markers) map.set(mk.id, mk)
    }
    for (const layer of layersData.layers) {
      for (const mk of layer.markers) {
        if (!map.has(mk.id)) map.set(mk.id, mk)
      }
    }
    for (const mk of layersData.portMarkers) {
      if (!map.has(mk.id)) map.set(mk.id, mk)
    }
    for (const mk of layersData.sectorMarkers) {
      if (!map.has(mk.id)) map.set(mk.id, mk)
    }
    return Array.from(map.values())
  }, [layersData, layerById, activeLayerId])

  const searchResults = useMemo<MapSearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []

    const hits: { hit: MapSearchHit; score: number }[] = []

    for (const d of geometry.districts) {
      const bn = d.nameBn.toLowerCase()
      const en = d.nameEn.toLowerCase()
      const famous = d.famousForBn.toLowerCase()
      const divBn = divisionNameMap.get(d.divisionId) ?? ''

      if (bn.includes(q) || en.includes(q) || famous.includes(q)) {
        const starts = bn.startsWith(q) || en.startsWith(q)
        hits.push({
          score: starts ? 100 : bn.includes(q) || en.includes(q) ? 85 : 55,
          hit: {
            kind: 'district',
            id: `dist-${d.id}`,
            labelBn: `${d.nameBn} জেলা`,
            subLabelBn: `${divBn} বিভাগ · ${d.nameEn}`,
            districtId: d.id,
          },
        })
      }

      for (let i = 0; i < d.upazilasBn.length; i++) {
        const upBn = d.upazilasBn[i]
        const upEn = d.upazilasEn[i] ?? ''
        const upBnLow = upBn.toLowerCase()
        const upEnLow = upEn.toLowerCase()
        if (upBnLow.includes(q) || upEnLow.includes(q)) {
          const starts = upBnLow.startsWith(q) || upEnLow.startsWith(q)
          hits.push({
            score: starts ? 80 : 65,
            hit: {
              kind: 'upazila',
              id: `up-${d.id}-${i}`,
              labelBn: upBn,
              subLabelBn: `উপজেলা/থানা · ${d.nameBn} জেলা`,
              districtId: d.id,
              upazilaNameBn: upBn,
            },
          })
        }
      }
    }

    for (const mk of searchableMarkers) {
      const titleBn = mk.titleBn.toLowerCase()
      const titleEn = (mk.titleEn ?? '').toLowerCase()
      const subBn = mk.subtitleBn.toLowerCase()
      if (titleBn.includes(q) || titleEn.includes(q) || subBn.includes(q)) {
        const starts = titleBn.startsWith(q) || titleEn.startsWith(q)
        hits.push({
          score: starts ? 90 : 70,
          hit: {
            kind: 'marker',
            id: `mk-${mk.id}`,
            labelBn: mk.titleBn,
            subLabelBn: `${mk.categoryBn} · ${mk.subtitleBn}`,
            marker: mk,
          },
        })
      }
    }

    for (const rv of layersData.rivers) {
      const bn = rv.nameBn.toLowerCase()
      const en = rv.nameEn.toLowerCase()
      if (bn.includes(q) || en.includes(q)) {
        hits.push({
          score: bn.startsWith(q) || en.startsWith(q) ? 88 : 68,
          hit: {
            kind: 'river',
            id: `rv-${rv.id}`,
            labelBn: `${rv.nameBn} নদী`,
            subLabelBn: `${rv.nameEn} · ${rv.confluenceBn}`,
            river: rv,
          },
        })
      }
    }

    hits.sort((a, b) => b.score - a.score)
    return hits.slice(0, 10).map((item) => item.hit)
  }, [searchQuery, geometry.districts, divisionNameMap, searchableMarkers, layersData.rivers])

  useEffect(() => {
    setHighlightIdx(0)
  }, [searchQuery])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const selectHit = (hit: MapSearchHit) => {
    onPickSearchHit(hit)
    setSearchQuery('')
    setDropdownOpen(false)
  }

  const activeCatStyle = CATEGORY_META[activeCategoryId] ?? CATEGORY_META.administration

  return (
    <section className="editorial-card rounded-2xl p-2.5 sm:p-3.5 space-y-2.5">
      {/* Row 1: 5 Colorful Category Tabs + Quiz CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
          role="tablist"
          aria-label="মানচিত্রের বিষয়সমূহ"
        >
          {layersData.categories.map((cat) => {
            const meta = CATEGORY_META[cat.id] ?? CATEGORY_META.administration
            const Icon = meta.icon
            const isActive = cat.id === activeCategoryId
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectCategory(cat.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
                  isActive
                    ? meta.activeClass
                    : 'border-[var(--paper-border)] bg-[var(--paper-recessed)]/70 text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{cat.labelBn}</span>
                <span className="sm:hidden">{cat.shortLabelBn}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onToggleQuizMode}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs sm:text-[13px] font-bold transition-all cursor-pointer ${
            quizMode
              ? 'border-amber-500 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm'
              : 'border-amber-500/45 bg-amber-500/12 text-amber-900 hover:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/40 dark:bg-amber-500/15'
          }`}
        >
          <Gamepad2 className="h-4 w-4 shrink-0" />
          <span>{quizMode ? 'কুইজ চালু' : 'ম্যাপ কুইজ'}</span>
        </button>
      </div>

      {/* Row 2: Scrollable Layer Pills for active category */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {activeCategoryLayers.map((layer) => {
          const isSelected = layer.id === activeLayerId
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => onSelectLayer(layer.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                isSelected
                  ? `${activeCatStyle.pillActiveClass} font-semibold shadow-xs`
                  : 'border-[var(--paper-border)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)]/50 hover:text-[var(--ink-primary)]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full transition-opacity ${
                  isSelected ? activeCatStyle.dotClass : 'bg-[var(--ink-muted)]/40'
                }`}
              />
              <span>{layer.shortTitleBn}</span>
            </button>
          )
        })}
      </div>

      {/* Row 3: Quick Overlay Toggles + Instant Search Autocomplete */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5 border-t border-[var(--paper-border)]/70">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)] mr-0.5">
            ওভারলে:
          </span>
          {OVERLAY_CHIPS.map((chip) => {
            const Icon = chip.icon
            const active = Boolean(overlays[chip.id])
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleOverlay(chip.id)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-medium transition-all cursor-pointer ${
                  active
                    ? chip.activeClass
                    : 'border-[var(--paper-border)] bg-transparent text-[var(--ink-muted)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span>{chip.labelBn}</span>
              </button>
            )
          })}
        </div>

        {/* Search input with live autocomplete */}
        <div ref={searchBoxRef} className="relative w-full sm:w-64 md:w-72 shrink-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setDropdownOpen(true)
            }}
            onKeyDown={(e) => {
              if (!dropdownOpen || searchResults.length === 0) return
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setHighlightIdx((prev) => (prev + 1) % searchResults.length)
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setHighlightIdx((prev) =>
                  prev === 0 ? searchResults.length - 1 : prev - 1
                )
              } else if (e.key === 'Enter') {
                e.preventDefault()
                selectHit(searchResults[highlightIdx] ?? searchResults[0])
              } else if (e.key === 'Escape') {
                setDropdownOpen(false)
              }
            }}
            placeholder="জেলা, উপজেলা বা স্থান খুঁজুন..."
            aria-label="জেলা, উপজেলা বা স্থান খুঁজুন"
            className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/55 py-1.5 pl-8 pr-7 text-xs sm:text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:bg-[var(--paper-card)] focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setDropdownOpen(false)
              }}
              aria-label="খোঁজ মুছুন"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {dropdownOpen && searchQuery.trim().length > 0 && (
            <div className="absolute right-0 left-0 top-full mt-1.5 z-40 max-h-72 overflow-y-auto rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] shadow-xl divide-y divide-[var(--paper-border)]/60">
              {searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[var(--ink-muted)] text-center">
                  কোনো জেলা, উপজেলা বা স্থান পাওয়া যায়নি
                </div>
              ) : (
                searchResults.map((hit, idx) => (
                  <button
                    key={hit.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectHit(hit)}
                    className={`w-full flex items-start gap-2 px-3 py-2 text-left transition-colors cursor-pointer ${
                      idx === highlightIdx
                        ? 'bg-teal-600/10 dark:bg-teal-400/15'
                        : 'hover:bg-[var(--paper-recessed)]/70'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-teal-700 dark:text-teal-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                        {hit.labelBn}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                        {hit.subLabelBn}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[var(--paper-recessed)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                      {hit.kind === 'district'
                        ? 'জেলা'
                        : hit.kind === 'upazila'
                          ? 'উপজেলা'
                          : hit.kind === 'river'
                            ? 'নদী'
                            : 'স্থান'}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
