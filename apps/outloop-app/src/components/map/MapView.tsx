'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Pin, Venue, Property } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { useMapStore } from '@/lib/stores'
import { MEDELLIN_CENTER, formatPrice } from '@/lib/utils'
import { Crosshair } from 'lucide-react'
import { trackVenueEvent } from '@/lib/utils/trackVenueEvent'

/**
 * Escapa caracteres HTML especiales antes de interpolar texto controlado por
 * el usuario (o por outloop-admin) dentro de un string que se pasará a
 * `innerHTML`/`popup.setHTML`. Nunca insertes texto de la base de datos en
 * esos métodos sin pasar antes por esta función (o sin usar textContent /
 * document.createElement, que es la opción preferida cuando no hace falta
 * markup).
 */
function escapeHtml(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
  sources: {
    carto: {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '© <a href="https://openstreetmap.org/copyright">OSM</a> © <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  layers: [{ id: 'carto', type: 'raster', source: 'carto' }],
}

interface MapViewProps {
  pins: Pin[]
  venues?: Venue[]
  properties?: Property[]
}

export function MapView({ pins, venues = [], properties = [] }: MapViewProps) {
  const { getMeta: getPinCategoryMeta } = useCategories('pin')
  const { getMeta: getVenueCategoryMeta } = useCategories('venue')
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map())
  const venueMarkers = useRef<Map<string, maplibregl.Marker>>(new Map())
  const propertyMarkers = useRef<Map<string, maplibregl.Marker>>(new Map())
  const userMarker = useRef<maplibregl.Marker | null>(null)
  const centeredOnUser = useRef(false)
  const isProgrammaticFly = useRef(false)

  const [isOffCenter, setIsOffCenter] = useState(false)

  const {
    userLocation,
    selectedPinId,
    setSelectedPinId,
    setShowNewPinModal,
    setNewPinCoords,
  } = useMapStore()

  const flyToUser = useCallback(() => {
    if (!map.current || !userLocation) return
    const [lng, lat] = userLocation
    isProgrammaticFly.current = true
    map.current.flyTo({
      center: [lng, lat],
      zoom: 15,
      duration: 900,
      essential: true,
    })
    setIsOffCenter(false)
  }, [userLocation])

  useEffect(() => {
    if (map.current || !mapContainer.current) return

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: MEDELLIN_CENTER,
      zoom: 12,
      fadeDuration: 0,
      attributionControl: false,
    })

    map.current.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-left'
    )

    map.current.on('dragstart', () => {
      if (!isProgrammaticFly.current) setIsOffCenter(true)
    })

    map.current.on('zoomstart', () => {
      if (!isProgrammaticFly.current) setIsOffCenter(true)
    })

    map.current.on('moveend', () => {
      isProgrammaticFly.current = false
    })

    map.current.on('click', (e) => {
      const coords: [number, number] = [e.lngLat.lng, e.lngLat.lat]
      setNewPinCoords(coords)
      setShowNewPinModal(true)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map.current || !userLocation) return
    const [lng, lat] = userLocation

    if (!centeredOnUser.current) {
      centeredOnUser.current = true
      isProgrammaticFly.current = true
      map.current.flyTo({
        center: [lng, lat],
        zoom: 15,
        duration: 1200,
        essential: true,
      })
    }

    if (!userMarker.current) {
      const el = document.createElement('div')
      el.className = 'user-location-marker'
      el.innerHTML = `
        <div class="user-dot">
          <div class="user-dot__halo"></div>
          <div class="user-dot__ring"></div>
          <div class="user-dot__core"></div>
        </div>`

      userMarker.current = new maplibregl.Marker({
        element: el,
        anchor: 'center',
        pitchAlignment: 'map',
        rotationAlignment: 'map',
      })
        .setLngLat([lng, lat])
        .addTo(map.current!)
    } else {
      userMarker.current.setLngLat([lng, lat])
    }
  }, [userLocation])

  const updateMarkers = useCallback(() => {
    if (!map.current) return

    const currentIds = new Set(pins.map(p => p.id))

    markers.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.remove()
        markers.current.delete(id)
      }
    })

    pins.forEach((pin) => {
      if (markers.current.has(pin.id)) return

      const meta = getPinCategoryMeta(pin.category)
      const isFull = (pin.member_count ?? 0) >= pin.max_members

      const el = document.createElement('div')

      const wrapper = document.createElement('div')
      wrapper.className = `pmarker${isFull ? ' pmarker--full' : ''}`
      wrapper.style.setProperty('--mc', isFull ? '#9ca3af' : meta.color)

      const pinDiv = document.createElement('div')
      pinDiv.className = 'pmarker__pin'
      const emojiSpan = document.createElement('span')
      emojiSpan.className = 'pmarker__emoji'
      // meta.emoji viene de config interna (no de input de usuario), pero
      // igual usamos textContent por defecto.
      emojiSpan.textContent = meta.emoji
      pinDiv.appendChild(emojiSpan)

      const labelSpan = document.createElement('span')
      labelSpan.className = 'pmarker__label'
      // pin.title lo escribe cualquier usuario autenticado: textContent evita
      // por completo la ejecución de HTML/atributos de evento (XSS).
      labelSpan.textContent = pin.title

      wrapper.appendChild(pinDiv)
      wrapper.appendChild(labelSpan)
      el.appendChild(wrapper)

      el.addEventListener('click', (e) => {
        e.stopPropagation()
        setSelectedPinId(pin.id)
      })

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map.current!)

      markers.current.set(pin.id, marker)
    })
  }, [pins, setSelectedPinId, getPinCategoryMeta])

  useEffect(() => {
    if (map.current?.isStyleLoaded()) {
      updateMarkers()
    } else {
      map.current?.on('load', updateMarkers)
    }
  }, [updateMarkers])

  useEffect(() => {
    if (!selectedPinId || !map.current) return
    const pin = pins.find(p => p.id === selectedPinId)
    if (pin) {
      isProgrammaticFly.current = true
      map.current.flyTo({
        center: [pin.lng, pin.lat],
        zoom: 15,
        duration: 500,
        offset: [0, -120],
      })
    }
  }, [selectedPinId, pins])

  const updateVenueMarkers = useCallback(() => {
    if (!map.current) return

    const currentIds = new Set(venues.map(v => v.id))

    venueMarkers.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.remove()
        venueMarkers.current.delete(id)
      }
    })

    venues.forEach((venue) => {
      if (venueMarkers.current.has(venue.id)) return

      const meta = getVenueCategoryMeta(venue.category)
      const isPremium = venue.partner_tier === 'premium'

      const el = document.createElement('div')

      const vWrapper = document.createElement('div')
      vWrapper.className = `vmarker${isPremium ? ' vmarker--premium' : ''}`
      vWrapper.style.setProperty('--vc', meta.color)

      const badge = document.createElement('div')
      badge.className = 'vmarker__badge'
      const vEmoji = document.createElement('span')
      vEmoji.className = 'vmarker__emoji'
      vEmoji.textContent = meta.emoji
      badge.appendChild(vEmoji)
      vWrapper.appendChild(badge)

      if (venue.discount_pct > 0) {
        const discountDiv = document.createElement('div')
        discountDiv.className = 'vmarker__discount'
        discountDiv.textContent = `-${venue.discount_pct}%`
        vWrapper.appendChild(discountDiv)
      }

      if (isPremium) {
        const vLabel = document.createElement('span')
        vLabel.className = 'vmarker__label'
        // venue.name lo controla outloop-admin hoy, pero se trata igual que
        // input no confiable: textContent, nunca innerHTML.
        vLabel.textContent = venue.name
        vWrapper.appendChild(vLabel)
      }

      el.appendChild(vWrapper)

      // El popup sí necesita markup (imagen, párrafos), así que no podemos
      // usar textContent aquí. En su lugar, escapamos con escapeHtml()
      // cualquier campo que venga de la base de datos antes de interpolarlo.
      const safeName = escapeHtml(venue.name)
      const safePhoto = escapeHtml(venue.photo_urls?.[0])
      const safeAddress = escapeHtml(venue.address)
      const safeHours = escapeHtml(venue.hours)
      const safeDescription = escapeHtml(venue.description)

      const popup = new maplibregl.Popup({ offset: 18, closeButton: true, className: 'vpopup', maxWidth: '260px' })
        .setHTML(`
          <div class="vpopup__inner">
            ${venue.photo_urls?.[0] ? `<img class="vpopup__photo" src="${safePhoto}" alt="${safeName}" />` : ''}
            <p class="vpopup__name">${safeName}</p>
            <p class="vpopup__meta">${escapeHtml(meta.label)}${venue.neighborhood ? ` · ${escapeHtml(venue.neighborhood)}` : ''}</p>
            ${venue.address ? `<p class="vpopup__row">📍 ${safeAddress}</p>` : ''}
            ${venue.hours ? `<p class="vpopup__row">🕒 ${safeHours}</p>` : ''}
            ${venue.description ? `<p class="vpopup__desc">${safeDescription}</p>` : ''}
            ${venue.discount_pct > 0 ? `<p class="vpopup__discount">🎟️ ${venue.discount_pct}% de descuento para la comunidad Outloop</p>` : ''}
            <div class="vpopup__actions">
              <a class="vpopup__action" data-venue-track="click_directions"
                 href="https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}"
                 target="_blank" rel="noopener noreferrer">📍 Cómo llegar</a>
              ${venue.phone ? `<a class="vpopup__action" data-venue-track="click_call" href="tel:${escapeHtml(venue.phone)}">📞 Llamar</a>` : ''}
            </div>
          </div>`)

      // Vista + clics en "cómo llegar"/"llamar" — fire-and-forget, ver
      // trackVenueEvent. El popup se recrea cada vez que cambia `venues`,
      // así que el listener de clic se agrega en cada `open` en vez de
      // una sola vez al montar.
      popup.on('open', () => {
        trackVenueEvent(venue.id, 'view')
        const el = popup.getElement()
        el?.querySelectorAll<HTMLAnchorElement>('[data-venue-track]').forEach((a) => {
          a.addEventListener('click', () => {
            const type = a.dataset.venueTrack as 'click_directions' | 'click_call'
            trackVenueEvent(venue.id, type)
          }, { once: true })
        })
      })

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([venue.lng, venue.lat])
        .setPopup(popup)
        .addTo(map.current!)

      // MapLibre solo abre el popup escuchando el click del propio mapa
      // (revisa e.originalEvent.target contra el elemento del marker). Si el
      // click no llega a burbujear hasta el mapa, ese mecanismo nunca se
      // dispara. Por eso hacemos stopPropagation (para no abrir el modal de
      // "nuevo pin") pero togglePopup() explícito para mostrar la info.
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        marker.togglePopup()
      })

      venueMarkers.current.set(venue.id, marker)
    })
  }, [venues, getVenueCategoryMeta])

  useEffect(() => {
    if (map.current?.isStyleLoaded()) {
      updateVenueMarkers()
    } else {
      map.current?.on('load', updateVenueMarkers)
    }
  }, [updateVenueMarkers])

  const updatePropertyMarkers = useCallback(() => {
    if (!map.current) return

    const currentIds = new Set(properties.map(p => p.id))

    propertyMarkers.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.remove()
        propertyMarkers.current.delete(id)
      }
    })

    properties.forEach((property) => {
      if (propertyMarkers.current.has(property.id)) return

      const isForSale = property.listing_type === 'venta'
      const el = document.createElement('div')

      const wrapper = document.createElement('div')
      wrapper.className = `remarker${property.featured ? ' remarker--featured' : ''}`

      const badge = document.createElement('div')
      badge.className = 'remarker__badge'
      const emoji = document.createElement('span')
      emoji.className = 'remarker__emoji'
      emoji.textContent = '🏠'
      badge.appendChild(emoji)
      wrapper.appendChild(badge)

      const label = document.createElement('span')
      label.className = 'remarker__label'
      // property.price/currency vienen de la DB, pero formatPrice solo
      // formatea números — no hay riesgo de XSS acá.
      label.textContent = formatPrice(property.price, property.currency)
      wrapper.appendChild(label)

      el.appendChild(wrapper)

      // El popup sí necesita markup — se escapa cualquier campo de texto
      // libre (title, neighborhood) antes de interpolar, igual que en los
      // popups de venues.
      const safeTitle = escapeHtml(property.title)
      const safeNeighborhood = escapeHtml(property.neighborhood)
      const safePhoto = escapeHtml(property.photo_urls?.[0])

      const popup = new maplibregl.Popup({ offset: 18, closeButton: true, className: 'repopup', maxWidth: '260px' })
        .setHTML(`
          <div class="repopup__inner">
            ${property.photo_urls?.[0] ? `<img class="repopup__photo" src="${safePhoto}" alt="${safeTitle}" />` : ''}
            <p class="repopup__price">${formatPrice(property.price, property.currency)}${isForSale ? '' : '/mes'}</p>
            <p class="repopup__name">${safeTitle}</p>
            <p class="repopup__meta">${isForSale ? 'En venta' : 'En arriendo'}${property.neighborhood ? ` · ${safeNeighborhood}` : ''}</p>
            <a class="repopup__cta" href="/property/${property.id}">Ver detalle →</a>
          </div>`)

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([property.lng, property.lat])
        .setPopup(popup)
        .addTo(map.current!)

      el.addEventListener('click', (e) => {
        e.stopPropagation()
        marker.togglePopup()
      })

      propertyMarkers.current.set(property.id, marker)
    })
  }, [properties])

  useEffect(() => {
    if (map.current?.isStyleLoaded()) {
      updatePropertyMarkers()
    } else {
      map.current?.on('load', updatePropertyMarkers)
    }
  }, [updatePropertyMarkers])

  return (
    <>
      <style>{`
        /* ── Atribución del mapa ──
           OJO: la atribución de OSM/CARTO NO se puede eliminar — la
           licencia ODbL de OpenStreetMap y los términos de CARTO la
           exigen, y CARTO puede cortar el acceso a los tiles si no
           aparece. Lo que sí se puede es integrarla al tema oscuro
           para que no se vea como una marca de agua pegada encima.
           Si se quiere un mapa totalmente sin atribución visible hace
           falta contratar un proveedor con plan white-label. */
        .maplibregl-ctrl-attrib {
          background: rgba(10, 10, 11, 0.55) !important;
          backdrop-filter: blur(8px);
          border-radius: 999px !important;
          font-size: 10px !important;
          line-height: 1.4 !important;
          padding: 2px 8px !important;
          margin: 0 0 6px 6px !important;
        }
        .maplibregl-ctrl-attrib a,
        .maplibregl-ctrl-attrib {
          color: rgba(244, 245, 247, 0.45) !important;
          text-decoration: none !important;
        }
        .maplibregl-ctrl-attrib a:hover { color: rgba(244, 245, 247, 0.8) !important; }
        /* Botón "i" del modo compacto — mismo tratamiento discreto */
        .maplibregl-ctrl-attrib-button {
          background-color: rgba(10, 10, 11, 0.55) !important;
          border-radius: 50% !important;
          opacity: 0.5;
        }
        .maplibregl-ctrl-attrib-button:hover { opacity: 1; }
        .maplibregl-ctrl-bottom-left { z-index: 1 !important; }

        /* ── Punto azul del usuario ── */
        .user-dot {
          position: relative;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .user-dot__halo {
          position: absolute;
          width: 52px;
          height: 52px;
          background: rgba(63, 212, 230, 0.15);
          border-radius: 50%;
          animation: halo-pulse 2.5s ease-out infinite;
        }
        .user-dot__ring {
          position: absolute;
          width: 28px;
          height: 28px;
          background: rgba(63, 212, 230, 0.3);
          border-radius: 50%;
          animation: halo-pulse 2.5s ease-out infinite 0.4s;
        }
        .user-dot__core {
          width: 16px;
          height: 16px;
          background: var(--color-cyan-500);
          border: 2.5px solid var(--color-ink-950);
          border-radius: 50%;
          box-shadow: 0 2px 8px rgba(63, 212, 230, 0.55);
          position: relative;
          z-index: 2;
        }
        @keyframes halo-pulse {
          0%   { transform: scale(0.5); opacity: 1; }
          100% { transform: scale(1.4); opacity: 0; }
        }

        /* ── Markers de pines — circulares con etiqueta, como el mockup ── */
        .pmarker { cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .pmarker__pin {
          width: 46px;
          height: 46px;
          border-radius: 50%;
          background: var(--mc);
          border: 3px solid var(--color-ink-950);
          box-shadow: 0 0 0 2px var(--mc), 0 4px 14px rgba(0,0,0,0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform .15s, box-shadow .15s;
          will-change: transform;
        }
        .pmarker:hover .pmarker__pin,
        .pmarker--selected .pmarker__pin {
          transform: scale(1.15);
          box-shadow: 0 0 0 3px var(--mc), 0 6px 20px rgba(0,0,0,0.55);
        }
        .pmarker--full .pmarker__pin { opacity: 0.55; }
        .pmarker__emoji {
          font-size: 19px;
          line-height: 1;
          display: block;
        }
        .pmarker__label {
          font-size: 10px;
          font-weight: 600;
          color: var(--color-mist-050);
          background: rgba(7, 12, 18, 0.82);
          padding: 2px 8px;
          border-radius: 999px;
          white-space: nowrap;
          max-width: 96px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .maplibregl-ctrl-attrib { font-size: 10px !important; }

        /* ── Markers de venues (negocios aliados) ── */
        .vmarker { cursor: pointer; position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .vmarker__badge {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: var(--vc);
          border: 2.5px solid rgba(7, 12, 18, 0.9);
          box-shadow: 0 3px 10px rgba(0,0,0,0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform .15s;
        }
        .vmarker:hover .vmarker__badge { transform: scale(1.15); }
        .vmarker--premium .vmarker__badge {
          width: 42px;
          height: 42px;
          box-shadow: 0 0 0 2px var(--color-accent-500), 0 3px 12px rgba(134, 134, 255, 0.5);
        }
        .vmarker--premium .vmarker__emoji { font-size: 18px; }
        .vmarker__emoji { font-size: 15px; line-height: 1; }
        .vmarker__discount {
          margin-top: 2px;
          background: var(--color-live-500);
          color: #fff;
          font-size: 9px;
          font-weight: 800;
          padding: 1px 5px;
          border-radius: 999px;
          white-space: nowrap;
        }
        .vmarker__label {
          font-size: 10px;
          font-weight: 700;
          color: var(--color-ink-950);
          background: var(--color-accent-500);
          padding: 2px 8px;
          border-radius: 999px;
          white-space: nowrap;
          max-width: 110px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .vpopup .maplibregl-popup-content {
          background: var(--color-ink-900);
          border: 1px solid var(--color-ink-700);
          border-radius: 20px;
          padding: 10px 14px;
          box-shadow: 0 12px 28px rgba(0,0,0,0.45);
        }
        .vpopup .maplibregl-popup-tip { border-top-color: var(--color-ink-900); }
        .vpopup .maplibregl-popup-close-button { color: var(--color-mist-500); font-size: 16px; padding: 2px 6px; }
        .vpopup .maplibregl-popup-close-button:hover { background: transparent; color: var(--color-mist-050); }
        .vpopup__photo {
          width: 100%;
          height: 96px;
          object-fit: cover;
          border-radius: 10px;
          margin: -2px 0 8px;
          display: block;
        }
        .vpopup__name { font-size: 13px; font-weight: 700; color: var(--color-mist-050); margin: 0; }
        .vpopup__meta { font-size: 11px; color: var(--color-mist-500); margin: 2px 0 0; }
        .vpopup__row { font-size: 11px; color: var(--color-mist-300); margin: 6px 0 0; line-height: 1.4; }
        .vpopup__desc { font-size: 11px; color: var(--color-mist-300); margin: 6px 0 0; line-height: 1.4; }
        .vpopup__discount { font-size: 11px; color: var(--color-cyan-500); font-weight: 600; margin: 6px 0 0; }

        /* ── Markers de inmuebles (módulo Promoción de Inmuebles) ── */
        .remarker { cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .remarker__badge {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          background: #e8b44a;
          border: 2.5px solid var(--color-ink-950);
          box-shadow: 0 3px 10px rgba(124, 92, 255, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform .15s;
        }
        .remarker:hover .remarker__badge { transform: scale(1.12); }
        .remarker--featured .remarker__badge {
          box-shadow: 0 0 0 2px var(--color-accent-500), 0 3px 12px rgba(134, 134, 255, 0.5);
        }
        .remarker__emoji { font-size: 17px; line-height: 1; }
        .remarker__label {
          font-size: 10px;
          font-weight: 700;
          color: var(--color-mist-050);
          background: rgba(124, 92, 255, 0.92);
          padding: 2px 8px;
          border-radius: 999px;
          white-space: nowrap;
          max-width: 120px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .repopup .maplibregl-popup-content {
          background: var(--color-ink-900);
          border: 1px solid var(--color-ink-700);
          border-radius: 20px;
          padding: 10px 14px;
          box-shadow: 0 12px 28px rgba(0,0,0,0.45);
        }
        .repopup .maplibregl-popup-tip { border-top-color: var(--color-ink-900); }
        .repopup .maplibregl-popup-close-button { color: var(--color-mist-500); font-size: 16px; padding: 2px 6px; }
        .repopup .maplibregl-popup-close-button:hover { background: transparent; color: var(--color-mist-050); }
        .repopup__photo {
          width: 100%;
          height: 96px;
          object-fit: cover;
          border-radius: 10px;
          margin: -2px 0 8px;
          display: block;
        }
        .repopup__price { font-size: 15px; font-weight: 800; color: #e8b44a; margin: 0; }
        .repopup__name { font-size: 12px; font-weight: 600; color: var(--color-mist-050); margin: 4px 0 0; }
        .repopup__meta { font-size: 11px; color: var(--color-mist-500); margin: 2px 0 0; }
        .repopup__cta {
          display: block;
          margin-top: 8px;
          font-size: 11px;
          font-weight: 700;
          color: var(--color-cyan-500);
          text-decoration: none;
        }
      `}</style>

      <div ref={mapContainer} className="w-full h-full" />

      {/* Botón reubicación — aparece solo cuando el mapa se aleja del usuario */}
      {isOffCenter && userLocation && (
        <button
          onClick={flyToUser}
          className="
            absolute bottom-52 left-4 z-20
            bg-ink-900 rounded-2xl p-3 shadow-lg
            text-cyan-500 hover:text-cyan-400
            hover:shadow-xl active:scale-95
            transition-all duration-150
            animate-slide-up
          "
          aria-label="Volver a mi ubicación"
        >
          <Crosshair className="w-5 h-5" />
        </button>
      )}
    </>
  )
}
