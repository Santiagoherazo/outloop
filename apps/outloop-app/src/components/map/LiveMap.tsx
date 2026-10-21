'use client'

import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { loadNocturnaStyle } from '@/lib/map/nocturnaStyle'
import { categoryIconSvg } from '@/lib/map/categoryIcons'

export interface LiveMapPerson {
  id: string
  name: string
  lat: number
  lng: number
  arrived?: boolean
  isMe?: boolean
}

interface LiveMapProps {
  center: [number, number] // [lng, lat] del punto de encuentro
  category: string
  people: LiveMapPerson[]
  className?: string
}

/** Mapa pequeño del punto de encuentro con quienes comparten ubicación.
 * Mismo estilo Nocturna (OpenFreeMap, sin key) que el mapa principal. */
export default function LiveMap({ center, category, people, className }: LiveMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const meetMarker = useRef<maplibregl.Marker | null>(null)
  const peopleMarkers = useRef<Map<string, maplibregl.Marker>>(new Map())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (map.current || !container.current) return
    const controller = new AbortController()
    let cancelled = false
    loadNocturnaStyle(controller.signal).then(style => {
      if (cancelled || map.current || !container.current) return
      const m = new maplibregl.Map({
        container: container.current, style, center, zoom: 15,
        fadeDuration: 0, attributionControl: false,
      })
      m.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')
      m.on('load', () => setReady(true))
      map.current = m
    })
    return () => {
      cancelled = true
      controller.abort()
      map.current?.remove()
      map.current = null
      meetMarker.current = null
      peopleMarkers.current.clear()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Punto de encuentro
  useEffect(() => {
    if (!ready || !map.current) return
    meetMarker.current?.remove()
    const el = document.createElement('div')
    el.style.cssText = 'width:52px;height:52px;border-radius:99px;background:#12281f;border:3px solid #4ADE80;color:#4ADE80;display:flex;align-items:center;justify-content:center;box-sizing:border-box'
    el.setAttribute('aria-label', 'Punto de encuentro')
    el.innerHTML = categoryIconSvg(category, 24)
    meetMarker.current = new maplibregl.Marker({ element: el }).setLngLat(center).addTo(map.current)
  }, [ready, center, category])

  // Personas + encuadre
  useEffect(() => {
    if (!ready || !map.current) return
    const seen = new Set<string>()
    for (const p of people) {
      seen.add(p.id)
      let mk = peopleMarkers.current.get(p.id)
      if (!mk) {
        const el = document.createElement('div')
        el.style.cssText = 'width:34px;height:34px;border-radius:99px;display:flex;align-items:center;justify-content:center;font:600 13px Outfit,system-ui,sans-serif;color:#0c0c16;box-sizing:border-box'
        mk = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map.current)
        peopleMarkers.current.set(p.id, mk)
      }
      const el = mk.getElement()
      el.textContent = p.isMe ? '' : (p.name.trim()[0] ?? '?').toUpperCase()
      el.style.background = p.isMe ? '#ffb27a' : 'linear-gradient(135deg,#b9f0d7,#8686ff)'
      el.style.border = `2px solid ${p.arrived ? '#4ADE80' : '#ffb27a'}`
      el.title = p.isMe ? 'Tú' : p.name
      mk.setLngLat([p.lng, p.lat])
    }
    for (const [id, mk] of peopleMarkers.current) {
      if (!seen.has(id)) { mk.remove(); peopleMarkers.current.delete(id) }
    }
    const b = new maplibregl.LngLatBounds(center, center)
    people.forEach(p => b.extend([p.lng, p.lat]))
    if (people.length > 0) map.current.fitBounds(b, { padding: 56, maxZoom: 16, duration: 600 })
  }, [ready, people, center])

  return <div ref={container} className={className} role="application" aria-label="Mapa del punto de encuentro" />
}
