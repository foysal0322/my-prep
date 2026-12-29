export type MapCategoryId =
  | 'administration'
  | 'history'
  | 'geography'
  | 'economy'
  | 'society'

export type MapLayerId =
  | 'divisions'
  | 'districts'
  | 'upazila_thana'
  | 'administration'
  | 'janapada'
  | 'empires'
  | 'liberation_1971'
  | 'history_tradition'
  | 'geography'
  | 'rivers'
  | 'forests'
  | 'weather'
  | 'disaster'
  | 'borders'
  | 'ports_trade'
  | 'economics'
  | 'old_population'
  | 'population_life'
  | 'education'
  | 'social_life'

export type MapOverlayId = 'rivers' | 'borders' | 'ports' | 'sectors_1971' | 'labels'

export interface MapProjectionConfig {
  minLon: number
  maxLon: number
  minLat: number
  maxLat: number
  width: number
  height: number
  padding: number
}

export interface DivisionGeo {
  id: string
  nameBn: string
  nameEn: string
  color: string
  darkColor: string
  areaSqKm: number
  population2022: number
  districtCount: number
  upazilaCount: number
  establishedYear: number
  headquartersBn: string
  center: [number, number]
  examHighlights: string[]
}

export interface DistrictGeo {
  id: string
  divisionId: string
  nameBn: string
  nameEn: string
  svgPath: string
  centroid: [number, number]
  bbox: [number, number, number, number]
  areaSqKm: number
  population2022: number
  densityPerSqKm: number
  literacyRate: number
  parliamentSeats: number
  upazilasBn: string[]
  upazilasEn: string[]
  famousForBn: string
  giProducts: string[]
  examKeywords: string[]
  quickFactsBn: string[]
}

export interface BangladeshGeometryData {
  schemaVersion: 1
  projection: MapProjectionConfig
  viewBox: string
  divisions: DivisionGeo[]
  districts: DistrictGeo[]
}

export interface MapLegendItem {
  id: string
  labelBn: string
  color: string
  darkColor?: string
}

export type MapMarkerIcon =
  | 'capital'
  | 'port'
  | 'river'
  | 'heritage'
  | 'forest'
  | 'university'
  | 'energy'
  | 'border'
  | 'sector'
  | 'ethnic'
  | 'disaster'
  | 'city'

export interface MapMarker {
  id: string
  titleBn: string
  titleEn?: string
  subtitleBn: string
  categoryBn: string
  lon: number
  lat: number
  districtId?: string
  color: string
  icon: MapMarkerIcon
  eraId?: string
  examNoteBn: string
  keywords?: string[]
}

export interface DistrictLayerDatum {
  valueLabelBn: string
  groupId: string
  color: string
  darkColor?: string
  noteBn: string
  numericValue?: number
}

export interface MapEraSpec {
  id: string
  labelBn: string
  periodBn: string
  summaryBn: string
  capitalMarkerIds: string[]
  districtGroups: Record<string, DistrictLayerDatum>
}

export interface MapLayerExamBrief {
  highYieldFacts: string[]
  mnemonics: string[]
  commonTraps: string[]
  pyqKeywords: string[]
}

export interface MapLayerSpec {
  id: MapLayerId
  categoryId: MapCategoryId
  titleBn: string
  shortTitleBn: string
  titleEn: string
  summaryBn: string
  visualType: 'categorical' | 'choropleth' | 'markers' | 'timeline'
  legend: MapLegendItem[]
  districtValues: Record<string, DistrictLayerDatum>
  markers: MapMarker[]
  eras?: MapEraSpec[]
  defaultOverlays?: MapOverlayId[]
  examBrief: MapLayerExamBrief
}

export interface MapCategorySpec {
  id: MapCategoryId
  labelBn: string
  shortLabelBn: string
  accentColor: string
  layerIds: MapLayerId[]
}

export interface MapRiverPath {
  id: string
  nameBn: string
  nameEn: string
  points: [number, number][]
  strokeWidth: number
  originBn: string
  confluenceBn: string
  lengthKm?: number
  examNoteBn: string
  keywords: string[]
}

export interface MapBorderSegment {
  id: string
  labelBn: string
  country: 'india' | 'myanmar' | 'bay_of_bengal'
  lengthKm: number
  districtIds: string[]
  color: string
  noteBn: string
}

export interface MapQuizQuestion {
  id: string
  categoryBn: string
  promptBn: string
  hintBn: string
  targetDistrictIds: string[]
  recommendedLayerId: MapLayerId
  explanationBn: string
  bcsRef?: string
}

export interface BangladeshLayersData {
  schemaVersion: 1
  categories: MapCategorySpec[]
  layers: MapLayerSpec[]
  rivers: MapRiverPath[]
  borders: MapBorderSegment[]
  portMarkers: MapMarker[]
  sectorMarkers: MapMarker[]
  quizBank: MapQuizQuestion[]
}
