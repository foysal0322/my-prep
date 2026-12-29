import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Lightbulb,
  MapPin,
  Search,
  Sparkles,
  Waves,
  X,
} from 'lucide-react'
import type {
  BangladeshGeometryData,
  BangladeshLayersData,
  DistrictGeo,
  DistrictLayerDatum,
  MapEraSpec,
  MapLayerSpec,
  MapMarker,
  MapRiverPath,
} from '../../types/map'
import type { BCSQuestion } from '../../types/question'
import { matchQuestionsForMapContext } from '../../lib/mapLoader'
import { MathText } from '../MathText'
import type { MapSelection } from './BangladeshMapCanvas'

interface MapDetailPanelProps {
  geometry: BangladeshGeometryData
  layersData: BangladeshLayersData
  activeLayer: MapLayerSpec
  activeEra: MapEraSpec | null
  selection: MapSelection
  highlightedUpazilaBn: string | null
  allQuestions: BCSQuestion[]
  theme: 'light' | 'dark'
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
  onSelectDistrict: (districtId: string, focus?: boolean) => void
  onSelectMarker: (marker: MapMarker, focus?: boolean) => void
  onClearSelection: () => void
  onFocusDistrict: (district: DistrictGeo) => void
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

function toBnDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d)
}

function formatBnNumber(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return toBnDigits(n.toLocaleString('en-IN'))
}

function formatPopulationCompactBn(pop: number): string {
  if (!Number.isFinite(pop) || pop <= 0) return '—'
  if (pop >= 10000000) {
    return `${toBnDigits((pop / 10000000).toFixed(2))} কোটি`
  }
  if (pop >= 100000) {
    return `${toBnDigits((pop / 100000).toFixed(2))} লক্ষ`
  }
  return formatBnNumber(pop)
}

function getContrastTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '').trim()
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex
  if (full.length !== 6) return '#ffffff'
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  if ([r, g, b].some(Number.isNaN)) return '#ffffff'
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.64 ? '#1c1917' : '#ffffff'
}

function MapPYQCard({ question }: { question: BCSQuestion }) {
  const [revealed, setRevealed] = useState(false)

  const correctSet = useMemo(() => {
    const set = new Set<string>()
    if (question.correctOption) set.add(question.correctOption.trim().toLowerCase())
    for (const opt of question.correctOptions ?? []) {
      set.add(opt.trim().toLowerCase())
    }
    return set
  }, [question.correctOption, question.correctOptions])

  return (
    <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-teal-700/12 px-2 py-0.5 text-[10.5px] font-bold text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
          {question.examName || `${question.bcsNumber}th BCS`}
        </span>
        {question.clusterSize > 1 && (
          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
            {toBnDigits(question.clusterSize)}× রিপিট
          </span>
        )}
      </div>

      <div className="text-[13px] font-semibold leading-relaxed text-[var(--ink-primary)]">
        <MathText text={question.question} />
      </div>

      {question.options && question.options.length > 0 && (
        <div className="grid grid-cols-1 gap-1">
          {question.options.map((opt) => {
            const isCorrect =
              revealed && correctSet.has(opt.label.trim().toLowerCase())
            return (
              <div
                key={opt.label}
                className={`rounded-lg border px-2.5 py-1.5 text-xs leading-snug transition-colors ${
                  isCorrect
                    ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-950 font-semibold dark:bg-emerald-500/18 dark:text-emerald-100'
                    : 'border-[var(--paper-border)]/70 bg-[var(--paper-recessed)]/45 text-[var(--ink-secondary)]'
                }`}
              >
                <span className="font-bold mr-1.5">{opt.label})</span>
                <MathText text={opt.text} preserveLineBreaks={false} />
              </div>
            )
          })}
        </div>
      )}

      <div className="pt-0.5">
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-recessed)]/70 px-2.5 py-1 text-[11.5px] font-semibold text-teal-800 hover:bg-[var(--paper-recessed)] dark:text-teal-300 cursor-pointer"
        >
          {revealed ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              <span>ব্যাখ্যা লুকান</span>
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              <span>উত্তর ও ব্যাখ্যা দেখুন</span>
            </>
          )}
        </button>
      </div>

      {revealed && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--paper-border)]/70">
          {question.correctAnswerText && (
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              সঠিক উত্তর:{' '}
              <MathText text={question.correctAnswerText} preserveLineBreaks={false} />
            </div>
          )}
          {question.explanation && (
            <div className="rounded-lg bg-[var(--paper-recessed)]/65 p-2.5 text-xs leading-relaxed text-[var(--ink-primary)]">
              <MathText text={question.explanation} />
            </div>
          )}
          {question.shortcutTechnique && (
            <div className="shortcut-box rounded-lg p-2 text-xs leading-relaxed text-[var(--ink-primary)]">
              <span className="font-bold text-amber-800 dark:text-amber-300">শর্টকাট: </span>
              <MathText text={question.shortcutTechnique} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function MapDetailPanel({
  geometry,
  layersData,
  activeLayer,
  activeEra,
  selection,
  highlightedUpazilaBn,
  allQuestions,
  theme,
  mobileOpen,
  onMobileOpenChange,
  onSelectDistrict,
  onSelectMarker,
  onClearSelection,
  onFocusDistrict,
}: MapDetailPanelProps) {
  const [upazilasExpanded, setUpazilasExpanded] = useState(true)
  const [upazilaFilter, setUpazilaFilter] = useState('')

  const divisionById = useMemo(
    () => new Map(geometry.divisions.map((d) => [d.id, d])),
    [geometry.divisions]
  )
  const districtById = useMemo(
    () => new Map(geometry.districts.map((d) => [d.id, d])),
    [geometry.districts]
  )

  const selectedDistrict: DistrictGeo | null =
    selection?.type === 'district'
      ? districtById.get(selection.districtId) ?? null
      : null
  const selectedMarker: MapMarker | null =
    selection?.type === 'marker' ? selection.marker : null
  const selectedRiver: MapRiverPath | null =
    selection?.type === 'river' ? selection.river : null

  useEffect(() => {
    setUpazilaFilter('')
    if (highlightedUpazilaBn) {
      setUpazilasExpanded(true)
    }
  }, [selection, highlightedUpazilaBn])

  // Layer datum for selected district
  const selectedDistrictDatum: DistrictLayerDatum | null = useMemo(() => {
    if (!selectedDistrict) return null
    if (activeLayer.visualType === 'timeline' && activeEra) {
      return (
        activeEra.districtGroups[selectedDistrict.id] ??
        activeLayer.districtValues[selectedDistrict.id] ??
        null
      )
    }
    return activeLayer.districtValues[selectedDistrict.id] ?? null
  }, [selectedDistrict, activeLayer, activeEra])

  // Filtered upazilas
  const filteredUpazilas = useMemo(() => {
    if (!selectedDistrict) return []
    const q = upazilaFilter.trim().toLowerCase()
    if (!q) return selectedDistrict.upazilasBn
    return selectedDistrict.upazilasBn.filter((bn, idx) => {
      const en = selectedDistrict.upazilasEn[idx] ?? ''
      return bn.toLowerCase().includes(q) || en.toLowerCase().includes(q)
    })
  }, [selectedDistrict, upazilaFilter])

  // Active layer markers (filtered by era if applicable)
  const layerMarkers = useMemo(() => {
    if (!activeEra) return activeLayer.markers
    return activeLayer.markers.filter(
      (m) =>
        !m.eraId ||
        m.eraId === activeEra.id ||
        activeEra.capitalMarkerIds.includes(m.id)
    )
  }, [activeLayer.markers, activeEra])

  // Live matched PYQs from allQuestions
  const matchedPYQs = useMemo(() => {
    if (allQuestions.length === 0) return []
    if (selectedDistrict) {
      const kws = [
        selectedDistrict.nameBn,
        selectedDistrict.nameEn,
        ...selectedDistrict.examKeywords,
        ...selectedDistrict.giProducts,
      ]
      return matchQuestionsForMapContext(allQuestions, kws, 8)
    }
    if (selectedMarker) {
      const distName = selectedMarker.districtId
        ? districtById.get(selectedMarker.districtId)?.nameBn
        : undefined
      const kws = [
        selectedMarker.titleBn,
        ...(selectedMarker.titleEn ? [selectedMarker.titleEn] : []),
        ...(selectedMarker.keywords ?? []),
        ...(distName ? [distName] : []),
      ]
      return matchQuestionsForMapContext(allQuestions, kws, 8)
    }
    if (selectedRiver) {
      const kws = [
        selectedRiver.nameBn,
        selectedRiver.nameEn,
        ...selectedRiver.keywords,
      ]
      return matchQuestionsForMapContext(allQuestions, kws, 8)
    }
    return matchQuestionsForMapContext(
      allQuestions,
      activeLayer.examBrief.pyqKeywords,
      8
    )
  }, [
    allQuestions,
    selectedDistrict,
    selectedMarker,
    selectedRiver,
    activeLayer.examBrief.pyqKeywords,
    districtById,
  ])

  const markerParentDistrict = selectedMarker?.districtId
    ? districtById.get(selectedMarker.districtId) ?? null
    : null

  // Mobile strip summary label
  const mobileStripTitle = selectedDistrict
    ? `${selectedDistrict.nameBn} জেলা (${selectedDistrict.nameEn})`
    : selectedMarker
      ? selectedMarker.titleBn
      : selectedRiver
        ? `${selectedRiver.nameBn} নদী`
        : `${activeLayer.shortTitleBn} · বিসিএস নোট`

  const mobileStripSub = selectedDistrict
    ? selectedDistrictDatum?.valueLabelBn ||
      `${toBnDigits(selectedDistrict.upazilasBn.length)}টি উপজেলা/থানা · ${toBnDigits(matchedPYQs.length)}টি বিসিএস প্রশ্ন`
    : selectedMarker
      ? selectedMarker.subtitleBn
      : selectedRiver
        ? selectedRiver.confluenceBn
        : `বিস্তারিত ও বিসিএস নোট দেখুন (${toBnDigits(matchedPYQs.length)}টি প্রশ্ন)`

  const renderPanelBody = () => {
    // 1. DISTRICT INSPECTOR
    if (selectedDistrict) {
      const div = divisionById.get(selectedDistrict.divisionId)
      const divColor = div
        ? theme === 'dark'
          ? div.darkColor
          : div.color
        : '#0f766e'

      return (
        <div className="space-y-4">
          {/* Top back & header */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>লেয়ার সারসংক্ষেপ</span>
              </button>
              <button
                type="button"
                onClick={() => onFocusDistrict(selectedDistrict)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-recessed)]/60 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-[var(--paper-recessed)] dark:text-teal-300 cursor-pointer"
              >
                <Crosshair className="h-3 w-3" />
                <span>ম্যাপে ফোকাস</span>
              </button>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink-primary)] leading-snug">
                  {selectedDistrict.nameBn} জেলা
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  {selectedDistrict.nameEn} District
                </p>
              </div>
              {div && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-border)] bg-[var(--paper-recessed)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--ink-primary)] shrink-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: divColor }}
                  />
                  {div.nameBn} বিভাগ
                </span>
              )}
            </div>
          </div>

          {/* Active Layer Specific Exam Note for this District */}
          {selectedDistrictDatum && (
            <div className="prep-nctb-box rounded-xl p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {activeEra
                    ? `${activeLayer.shortTitleBn} · ${activeEra.labelBn}`
                    : `${activeLayer.shortTitleBn} নোট`}
                </span>
                {selectedDistrictDatum.valueLabelBn && (() => {
                  const badgeBg =
                    theme === 'dark'
                      ? selectedDistrictDatum.darkColor ||
                        selectedDistrictDatum.color
                      : selectedDistrictDatum.color
                  return (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-bold shadow-2xs"
                      style={{
                        backgroundColor: badgeBg,
                        color: getContrastTextColor(badgeBg),
                      }}
                    >
                      {selectedDistrictDatum.valueLabelBn}
                    </span>
                  )
                })()}
              </div>
              <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--ink-primary)]">
                {selectedDistrictDatum.noteBn}
              </p>
            </div>
          )}

          {/* 6 District Stat Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">আয়তন</div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">
                {formatBnNumber(selectedDistrict.areaSqKm)}
                <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                  {' '}
                  ব.কিমি
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">জনসংখ্যা</div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">
                {formatPopulationCompactBn(selectedDistrict.population2022)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">ঘনত্ব</div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">
                {formatBnNumber(selectedDistrict.densityPerSqKm)}
                <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                  /ব.কিমি
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">সাক্ষরতা</div>
              <div className="text-xs font-bold text-teal-800 dark:text-teal-300 mt-0.5">
                {toBnDigits(selectedDistrict.literacyRate.toFixed(1))}%
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">সংসদীয় আসন</div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">
                {toBnDigits(selectedDistrict.parliamentSeats)} টি
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 p-2">
              <div className="text-[10px] text-[var(--ink-muted)]">উপজেলা/থানা</div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">
                {toBnDigits(selectedDistrict.upazilasBn.length)} টি
              </div>
            </div>
          </div>

          {/* Famous For & GI Products */}
          {(selectedDistrict.famousForBn || selectedDistrict.giProducts.length > 0) && (
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                <Award className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>বিখ্যাত পরিচিতি ও GI পণ্য</span>
              </div>
              {selectedDistrict.famousForBn && (
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {selectedDistrict.famousForBn}
                </p>
              )}
              {selectedDistrict.giProducts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {selectedDistrict.giProducts.map((gi) => (
                    <span
                      key={gi}
                      className="inline-flex items-center rounded-full bg-amber-500/14 border border-amber-500/35 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200"
                    >
                      GI · {gi}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick BCS Facts */}
          {selectedDistrict.quickFactsBn.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>বিসিএস পরীক্ষার গুরুত্বপূর্ণ তথ্য</span>
              </h3>
              <ul className="space-y-1.5">
                {selectedDistrict.quickFactsBn.map((fact, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-lg bg-[var(--paper-recessed)]/55 px-2.5 py-1.5 text-xs leading-relaxed text-[var(--ink-primary)]"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600 dark:bg-teal-400" />
                    <span>{fact}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Collapsible & Searchable Upazila / Thana List */}
          <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] overflow-hidden">
            <button
              type="button"
              onClick={() => setUpazilasExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[var(--paper-recessed)]/60 transition-colors cursor-pointer"
            >
              <span className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                উপজেলা ও থানা তালিকা ({toBnDigits(selectedDistrict.upazilasBn.length)}টি)
              </span>
              {upazilasExpanded ? (
                <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
              )}
            </button>

            {upazilasExpanded && (
              <div className="px-3 pb-3 pt-1 space-y-2 border-t border-[var(--paper-border)]/70">
                {selectedDistrict.upazilasBn.length > 7 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={upazilaFilter}
                      onChange={(e) => setUpazilaFilter(e.target.value)}
                      placeholder="উপজেলা খুঁজুন..."
                      className="w-full rounded-lg border border-[var(--paper-border)] bg-[var(--paper-recessed)]/50 py-1 pl-8 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {filteredUpazilas.length === 0 ? (
                    <span className="text-xs text-[var(--ink-muted)] py-1">
                      কোনো উপজেলা পাওয়া যায়নি
                    </span>
                  ) : (
                    filteredUpazilas.map((upBn) => {
                      const isHighlighted =
                        highlightedUpazilaBn &&
                        highlightedUpazilaBn.toLowerCase() === upBn.toLowerCase()
                      return (
                        <span
                          key={upBn}
                          className={`rounded-lg border px-2 py-0.5 text-[11.5px] font-medium ${
                            isHighlighted
                              ? 'border-amber-500 bg-amber-500/20 text-amber-950 font-bold dark:text-amber-100'
                              : 'border-[var(--paper-border)] bg-[var(--paper-recessed)]/65 text-[var(--ink-primary)]'
                          }`}
                        >
                          {upBn}
                        </span>
                      )
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Live Linked Past BCS PYQs */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                সংশ্লিষ্ট বিসিএস প্রশ্ন (PYQs)
              </span>
              <span className="rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                {toBnDigits(matchedPYQs.length)}টি
              </span>
            </h3>

            {matchedPYQs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--paper-border)] p-3 text-xs text-[var(--ink-muted)] text-center">
                এই জেলার সরাসরি কোনো বিসিএস প্রশ্ন মেলেনি।
              </p>
            ) : (
              <div className="space-y-2">
                {matchedPYQs.map((q) => (
                  <MapPYQCard key={q.uid} question={q} />
                ))}
              </div>
            )}
          </div>
        </div>
      )
    }

    // 2. MARKER INSPECTOR
    if (selectedMarker) {
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>লেয়ার সারসংক্ষেপ</span>
            </button>

            <div className="flex items-start gap-2.5">
              <span
                className="mt-1 h-3.5 w-3.5 rounded-full shrink-0 ring-4 ring-black/5 dark:ring-white/10"
                style={{ backgroundColor: selectedMarker.color }}
              />
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-[var(--paper-recessed)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)] mb-1">
                  {selectedMarker.categoryBn}
                </span>
                <h2 className="text-lg font-extrabold text-[var(--ink-primary)] leading-snug">
                  {selectedMarker.titleBn}
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  {selectedMarker.subtitleBn}
                  {selectedMarker.titleEn ? ` · ${selectedMarker.titleEn}` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="prep-nctb-box rounded-xl p-3 space-y-1">
            <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              বিসিএস পরীক্ষার নোট
            </div>
            <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--ink-primary)]">
              {selectedMarker.examNoteBn}
            </p>
          </div>

          {markerParentDistrict && (
            <button
              type="button"
              onClick={() => onSelectDistrict(markerParentDistrict.id, true)}
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-teal-600/35 bg-teal-700/10 px-3 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-700/16 dark:text-teal-200 dark:border-teal-400/35 transition-colors cursor-pointer"
            >
              <span>{markerParentDistrict.nameBn} জেলার সম্পূর্ণ তথ্য ও উপজেলা দেখুন</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          )}

          {/* Linked PYQs */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                সংশ্লিষ্ট বিসিএস প্রশ্ন (PYQs)
              </span>
              <span className="rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                {toBnDigits(matchedPYQs.length)}টি
              </span>
            </h3>
            {matchedPYQs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--paper-border)] p-3 text-xs text-[var(--ink-muted)] text-center">
                এই স্থানের সরাসরি কোনো বিসিএস প্রশ্ন পাওয়া যায়নি।
              </p>
            ) : (
              <div className="space-y-2">
                {matchedPYQs.map((q) => (
                  <MapPYQCard key={q.uid} question={q} />
                ))}
              </div>
            )}
          </div>
        </div>
      )
    }

    // 3. RIVER INSPECTOR
    if (selectedRiver) {
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-recessed)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>লেয়ার সারসংক্ষেপ</span>
            </button>

            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600/15 text-sky-700 dark:text-sky-300 shrink-0">
                  <Waves className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[var(--ink-primary)] leading-snug">
                    {selectedRiver.nameBn} নদী
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {selectedRiver.nameEn} River
                  </p>
                </div>
              </div>
              {selectedRiver.lengthKm && (
                <span className="rounded-full bg-sky-600/14 px-2.5 py-1 text-[11px] font-bold text-sky-800 dark:text-sky-200 shrink-0">
                  ~{formatBnNumber(selectedRiver.lengthKm)} কিমি
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/55 p-2.5">
              <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                উৎপত্তি / প্রবেশস্থল
              </div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5 leading-snug">
                {selectedRiver.originBn}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-recessed)]/55 p-2.5">
              <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                মিলনস্থল / মোহনা
              </div>
              <div className="text-xs font-bold text-[var(--ink-primary)] mt-0.5 leading-snug">
                {selectedRiver.confluenceBn}
              </div>
            </div>
          </div>

          <div className="prep-nctb-box rounded-xl p-3 space-y-1">
            <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              বিসিএস নোট
            </div>
            <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--ink-primary)]">
              {selectedRiver.examNoteBn}
            </p>
          </div>

          {/* Linked PYQs */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                সংশ্লিষ্ট বিসিএস প্রশ্ন (PYQs)
              </span>
              <span className="rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                {toBnDigits(matchedPYQs.length)}টি
              </span>
            </h3>
            {matchedPYQs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--paper-border)] p-3 text-xs text-[var(--ink-muted)] text-center">
                এই নদীর সরাসরি কোনো বিসিএস প্রশ্ন পাওয়া যায়নি।
              </p>
            ) : (
              <div className="space-y-2">
                {matchedPYQs.map((q) => (
                  <MapPYQCard key={q.uid} question={q} />
                ))}
              </div>
            )}
          </div>
        </div>
      )
    }

    // 4. DEFAULT: ACTIVE LAYER EXAM BRIEF
    const category = layersData.categories.find(
      (c) => c.id === activeLayer.categoryId
    )

    return (
      <div className="space-y-4">
        {/* Layer Header */}
        <div className="space-y-1.5">
          {category && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-recessed)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
              <Compass className="h-3 w-3 text-teal-700 dark:text-teal-400" />
              {category.labelBn}
            </span>
          )}
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink-primary)] leading-snug">
            {activeLayer.titleBn}
          </h2>
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            {activeLayer.summaryBn}
          </p>
        </div>

        {/* Active Era Summary when timeline */}
        {activeEra && (
          <div className="shortcut-box rounded-xl p-3 space-y-1">
            <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
              {activeEra.labelBn} ({activeEra.periodBn})
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
              {activeEra.summaryBn}
            </p>
          </div>
        )}

        {/* Tap prompt hint */}
        <div className="rounded-xl border border-dashed border-teal-600/35 bg-teal-700/6 px-3 py-2 text-[11.5px] text-teal-900 dark:text-teal-200 flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span>
            মানচিত্রের যেকোনো জেলা, নদী বা পিনে ট্যাপ করে উপজেলা তালিকা ও বিসিএস প্রশ্ন দেখুন।
          </span>
        </div>

        {/* High-Yield BCS Facts */}
        {activeLayer.examBrief.highYieldFacts.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              <span>বিসিএস হাই-ইয়েল্ড তথ্য</span>
            </h3>
            <ul className="space-y-1.5">
              {activeLayer.examBrief.highYieldFacts.map((fact, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg bg-[var(--paper-recessed)]/55 px-2.5 py-1.5 text-xs leading-relaxed text-[var(--ink-primary)]"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600 dark:bg-teal-400" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Mnemonics */}
        {activeLayer.examBrief.mnemonics.length > 0 && (
          <div className="prep-mnemonic-box rounded-xl p-3 space-y-1.5">
            <h3 className="text-xs font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5" />
              <span>মনে রাখার কৌশল</span>
            </h3>
            <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
              {activeLayer.examBrief.mnemonics.map((m, i) => (
                <li key={i}>• {m}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Common Exam Traps */}
        {activeLayer.examBrief.commonTraps.length > 0 && (
          <div className="prep-trap-box rounded-xl p-3 space-y-1.5">
            <h3 className="text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>পরীক্ষার সাধারণ ফাঁদ (সতর্কতা)</span>
            </h3>
            <ul className="space-y-1 text-xs leading-relaxed text-[var(--ink-primary)]">
              {activeLayer.examBrief.commonTraps.map((t, i) => (
                <li key={i}>• {t}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Clickable Landmarks / Markers List */}
        {layerMarkers.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                গুরুত্বপূর্ণ স্থান ও চিহ্ন
              </span>
              <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                {toBnDigits(layerMarkers.length)}টি
              </span>
            </h3>
            <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
              {layerMarkers.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => onSelectMarker(mk, true)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-card)] px-2.5 py-2 text-left hover:border-teal-600/50 hover:bg-[var(--paper-recessed)]/55 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: mk.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                        {mk.titleBn}
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                        {mk.subtitleBn}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Top Live Matched Past BCS PYQs */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-[var(--ink-primary)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <BookOpenCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              এই লেয়ারের বিসিএস প্রশ্ন (PYQs)
            </span>
            <span className="rounded-full bg-[var(--paper-recessed)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
              {toBnDigits(matchedPYQs.length)}টি
            </span>
          </h3>

          {matchedPYQs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--paper-border)] p-3 text-xs text-[var(--ink-muted)] text-center">
              এই লেয়ারের জন্য কোনো প্রশ্ন মেলেনি।
            </p>
          ) : (
            <div className="space-y-2">
              {matchedPYQs.map((q) => (
                <MapPYQCard key={q.uid} question={q} />
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop Sticky Side Inspector (lg+) */}
      <aside className="hidden lg:flex flex-col editorial-card rounded-2xl overflow-hidden sticky top-20 h-[calc(100vh-14.5rem)] min-h-[580px] max-h-[820px]">
        <div className="flex-1 overflow-y-auto p-4">{renderPanelBody()}</div>
      </aside>

      {/* Mobile Compact Floating Summary Strip (< lg) */}
      <div className="lg:hidden sticky bottom-2 z-30 pb-safe">
        <button
          type="button"
          onClick={() => onMobileOpenChange(true)}
          className="w-full flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-card)]/96 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-left cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300 shrink-0">
              {selectedRiver ? (
                <Waves className="h-4 w-4" />
              ) : (
                <MapPin className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-[var(--ink-primary)] truncate">
                {mobileStripTitle}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                {mobileStripSub}
              </div>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-2.5 py-1.5 text-[11px] font-bold text-white dark:bg-teal-600">
            <span>বিস্তারিত</span>
            <ChevronUp className="h-3.5 w-3.5" />
          </span>
        </button>
      </div>

      {/* Mobile Slide-Up Bottom Sheet (< lg) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="মানচিত্রের বিস্তারিত তথ্য"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => onMobileOpenChange(false)}
          />

          {/* Sheet Surface */}
          <div className="relative z-10 flex flex-col max-h-[84vh] rounded-t-3xl border-t border-[var(--paper-border)] bg-[var(--paper-card)] shadow-2xl pb-safe">
            {/* Drag Handle + Close Bar */}
            <div className="flex items-center justify-between px-4 pt-2.5 pb-2 border-b border-[var(--paper-border)]/70">
              <div className="w-8" />
              <div className="h-1.5 w-11 rounded-full bg-[var(--ink-muted)]/35" />
              <button
                type="button"
                onClick={() => onMobileOpenChange(false)}
                aria-label="বন্ধ করুন"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5">
              {renderPanelBody()}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
