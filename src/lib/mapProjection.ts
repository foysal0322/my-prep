import type { MapProjectionConfig } from '../types/map'

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Aspect-ratio-preserving equirectangular projection weighted by cos(midLat).
 * Mirrors the exact projection math used in scripts/build_bangladesh_map_data.py
 * so markers, rivers, and district SVG paths align seamlessly.
 */
export function projectLonLat(
  lon: number,
  lat: number,
  proj: MapProjectionConfig
): [number, number] {
  const midLat = (proj.minLat + proj.maxLat) / 2
  const cosLat = Math.cos((midLat * Math.PI) / 180)
  const spanX = Math.max(1e-6, (proj.maxLon - proj.minLon) * cosLat)
  const spanY = Math.max(1e-6, proj.maxLat - proj.minLat)

  const availW = Math.max(1, proj.width - proj.padding * 2)
  const availH = Math.max(1, proj.height - proj.padding * 2)
  const scale = Math.min(availW / spanX, availH / spanY)

  const contentW = spanX * scale
  const contentH = spanY * scale
  const offsetX = (proj.width - contentW) / 2
  const offsetY = (proj.height - contentH) / 2

  const x = offsetX + (lon - proj.minLon) * cosLat * scale
  const y = offsetY + (proj.maxLat - lat) * scale
  return [round1(x), round1(y)]
}

/**
 * Converts a sequence of [lon, lat] waypoints into an open SVG polyline path string.
 */
export function pointsToSvgPath(
  points: [number, number][],
  proj: MapProjectionConfig
): string {
  if (!points || points.length === 0) return ''
  let path = ''
  for (let i = 0; i < points.length; i++) {
    const [lon, lat] = points[i]
    const [x, y] = projectLonLat(lon, lat, proj)
    path += i === 0 ? `M${x} ${y}` : `L${x} ${y}`
  }
  return path
}
