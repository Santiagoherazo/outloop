import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatDistanceToNow, differenceInMinutes, differenceInHours } from 'date-fns'
import { es } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getCountdown(expiresAt: string): string {
  const now = new Date()
  const expires = new Date(expiresAt)
  const totalMinutes = differenceInMinutes(expires, now)

  if (totalMinutes <= 0) return 'Expirado'
  if (totalMinutes < 60) return `${totalMinutes}m`

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
}

export function getUrgencyLevel(expiresAt: string): 'critical' | 'warning' | 'normal' {
  const minutes = differenceInMinutes(new Date(expiresAt), new Date())
  if (minutes <= 15) return 'critical'
  if (minutes <= 45) return 'warning'
  return 'normal'
}

export function timeAgo(date: string): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: es })
}

export function getExpiryDate(duration: '1h' | '3h' | 'today'): Date {
  const now = new Date()
  if (duration === '1h') return new Date(now.getTime() + 1 * 60 * 60 * 1000)
  if (duration === '3h') return new Date(now.getTime() + 3 * 60 * 60 * 1000)
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  return end
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function truncate(str: string, length: number): string {
  return str.length > length ? str.slice(0, length) + '…' : str
}

export function getDistanceKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)}m`
  return `${km.toFixed(1)}km`
}

/** Precio de inmuebles — sin decimales, con separador de miles local. */
export function formatPrice(price: number, currency = 'COP'): string {
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(price)
  } catch {
    return `${currency} ${price.toLocaleString('es-CO')}`
  }
}

export const MEDELLIN_CENTER: [number, number] = [-75.5636, 6.2442]

export interface CityLike {
  key: string
  name: string
  center_lat: number
  center_lng: number
  radius_km: number
}

/**
 * Encuentra la ciudad activa más cercana a unas coordenadas, siempre que
 * caiga dentro de su `radius_km` — así se detecta "cambio de ciudad" sin
 * depender de un servicio de geocoding pago. Si no cae dentro de ninguna,
 * devuelve la más cercana igual (mejor esfuerzo) junto con su distancia,
 * para que quien llama decida si vale la pena preguntar.
 */
export function nearestCity(
  lat: number, lng: number, cities: CityLike[]
): { city: CityLike; distanceKm: number; withinRadius: boolean } | null {
  if (cities.length === 0) return null
  let best = cities[0]
  let bestDistance = getDistanceKm(lat, lng, best.center_lat, best.center_lng)
  for (const c of cities.slice(1)) {
    const d = getDistanceKm(lat, lng, c.center_lat, c.center_lng)
    if (d < bestDistance) { best = c; bestDistance = d }
  }
  return { city: best, distanceKm: bestDistance, withinRadius: bestDistance <= best.radius_km }
}
