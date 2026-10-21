'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Pin, Venue, Property } from '@/types'
import { useCategories } from '@/lib/hooks/useCategories'
import { useMapStore } from '@/lib/stores'
import { MEDELLIN_CENTER, formatPrice } from '@/lib/utils'
import { Crosshair } from 'lucide-react'
import { loadNocturnaStyle } from '@/lib/map/nocturnaStyle'
import { categoryIconSvg } from '@/lib/map/categoryIcons'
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
  const [mapReady, setMapReady] = useState(false)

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
    const controller = new AbortController()
    let cancelled = false

    loadNocturnaStyle(controller.signal).then((style) => {
      if (cancelled || map.current || !mapContainer.current) return

      const instance = new maplibregl.Map({
        container: mapContainer.current,
        style,
        center: MEDELLIN_CENTER,
        zoom: 12,
        fadeDuration: 0,
        attributionControl: false,
      })
      map.current = instance

      instance.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        'bottom-left'
      )

      instance.on('dragstart', () => {
        if (!isProgrammaticFly.current) setIsOffCenter(true)
      })

      instance.on('zoomstart', () => {
        if (!isProgrammaticFly.current) setIsOffCenter(true)
      })

      instance.on('moveend', () => {
        isProgrammaticFly.current = false
      })

      instance.on('click', (e) => {
        const coords: [number, number] = [e.lngLat.lng, e.lngLat.lat]
        setNewPinCoords(coords)
        setShowNewPinModal(true)
      })

      instance.on('load', () => setMapReady(true))
    })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      map.current?.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    if (!mapReady || !map.current || !userLocation) return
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
  }, [userLocation, mapReady])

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
      const pinIcon = categoryIconSvg(pin.category, 21)
      if (pinIcon) {
        // SVG estático definido en lib/map/categoryIcons (no input de usuario).
        pinDiv.innerHTML = pinIcon
      } else {
        const emojiSpan = document.createElement('span')
        emojiSpan.className = 'pmarker__emoji'
        // Categoría nueva creada desde el admin: cae al emoji de la BD.
        emojiSpan.textContent = meta.emoji
        pinDiv.appendChild(emojiSpan)
      }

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
    if (mapReady) updateMarkers()
  }, [mapReady, updateMarkers])

  useEffect(() => {
    if (!mapReady || !selectedPinId || !map.current) return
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
  }, [selectedPinId, pins, mapReady])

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
      const venueIcon = categoryIconSvg(venue.category, isPremium ? 20 : 17)
      if (venueIcon) {
        badge.innerHTML = venueIcon
      } else {
        const vEmoji = document.createElement('span')
        vEmoji.className = 'vmarker__emoji'
        vEmoji.textContent = meta.emoji
        badge.appendChild(vEmoji)
      }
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
            ${venue.address ? `<p class="vpopup__row">${safeAddress}</p>` : ''}
            ${venue.hours ? `<p class="vpopup__row">${safeHours}</p>` : ''}
            ${venue.description ? `<p class="vpopup__desc">${safeDescription}</p>` : ''}
            ${venue.discount_pct > 0 ? `<p class="vpopup__discount">${venue.discount_pct}% de descuento para la comunidad Outloop</p>` : ''}
            <div class="vpopup__actions">
              <a class="vpopup__action" data-venue-track="click_directions"
                 href="https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}"
                 target="_blank" rel="noopener noreferrer">Cómo llegar</a>
              ${venue.phone ? `<a class="vpopup__action" data-venue-track="click_call" href="tel:${escapeHtml(venue.phone)}">Llamar</a>` : ''}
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
    if (mapReady) updateVenueMarkers()
  }, [mapReady, updateVenueMarkers])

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
      badge.innerHTML = categoryIconSvg('home', 18)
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
    if (mapReady) updatePropertyMarkers()
  }, [mapReady, updatePropertyMarkers])

  return (
    <>
      <style>{`
        /* ── Atribución ──
           Debe seguir visible (ODbL de OpenStreetMap + OpenMapTiles).
           Solo la integramos al tema: píldora de vidrio discreta. */
        .maplibregl-ctrl-attrib {
          background: rgba(22, 22, 42, 0.7) !important;
          backdrop-filter: blur(8px);
          border-radius: 999px !important;
          font-size: 10px !important;
          line-height: 1.4 !important;
          padding: 2px 8px !important;
          margin: 0 0 6px 6px !important;
        }
        .maplibregl-ctrl-attrib,
        .maplibregl-ctrl-attrib a {
          color: rgba(185, 182, 255, 0.75) !important;
          text-decoration: none !important;
        }
        .maplibregl-ctrl-attrib a:hover { color: #edebff !important; }
        .maplibregl-ctrl-attrib-button {
          background-color: rgba(22, 22, 42, 0.7) !important;
          border-radius: 50% !important;
          opacity: 0.7;
        }
        .maplibregl-ctrl-attrib-button:hover { opacity: 1; }
        .maplibregl-ctrl-bottom-left { z-index: 1 !important; }

        /* ── Mi ubicación ── */
        .user-dot { position: relative; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; }
        .user-dot__halo { position: absolute; width: 52px; height: 52px; background: rgba(185, 240, 215, 0.16); border-radius: 50%; animation: halo-pulse 2.5s ease-out infinite; }
        .user-dot__ring { position: absolute; width: 28px; height: 28px; background: rgba(185, 240, 215, 0.3); border-radius: 50%; animation: halo-pulse 2.5s ease-out infinite 0.4s; }
        .user-dot__core { width: 16px; height: 16px; background: var(--color-glow-start); border: 3px solid var(--color-ink-950); border-radius: 50%; box-shadow: 0 2px 8px rgba(185, 240, 215, 0.55); position: relative; z-index: 2; box-sizing: border-box; }
        @keyframes halo-pulse { 0% { transform: scale(0.5); opacity: 1; } 100% { transform: scale(1.4); opacity: 0; } }

        /* ── Planes: burbuja oscura con borde y ícono del color de la categoría ── */
        .pmarker { cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .pmarker__pin {
          width: 46px; height: 46px; border-radius: 50%;
          background: var(--color-ink-900);
          border: 2px solid var(--mc);
          color: var(--mc);
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
          display: flex; align-items: center; justify-content: center;
          box-sizing: border-box;
          transition: transform .15s, box-shadow .15s;
          will-change: transform;
        }
        .pmarker:hover .pmarker__pin,
        .pmarker--selected .pmarker__pin { transform: scale(1.14); box-shadow: 0 0 0 5px color-mix(in srgb, var(--mc) 25%, transparent), 0 8px 22px rgba(0, 0, 0, 0.55); }
        .pmarker--full .pmarker__pin { opacity: 0.5; }
        .pmarker__emoji { font-size: 19px; line-height: 1; display: block; }
        .pmarker__label {
          font-size: 10.5px; font-weight: 700; color: var(--color-mist-050);
          background: rgba(12, 12, 22, 0.86);
          padding: 2px 9px; border-radius: 999px; white-space: nowrap;
          max-width: 104px; overflow: hidden; text-overflow: ellipsis;
        }

        /* ── Aliados ── */
        .vmarker { cursor: pointer; position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .vmarker__badge {
          width: 36px; height: 36px; border-radius: 12px;
          background: color-mix(in srgb, var(--vc) 18%, var(--color-ink-900));
          border: 2px solid var(--vc); color: var(--vc);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
          display: flex; align-items: center; justify-content: center;
          box-sizing: border-box; transition: transform .15s;
        }
        .vmarker:hover .vmarker__badge { transform: scale(1.12); }
        .vmarker--premium .vmarker__badge { width: 42px; height: 42px; box-shadow: 0 0 0 3px color-mix(in srgb, var(--vc) 28%, transparent), 0 4px 14px rgba(0, 0, 0, 0.45); }
        .vmarker__emoji { font-size: 15px; line-height: 1; }
        .vmarker__discount {
          background: rgba(12, 12, 22, 0.88); color: #ffc299;
          font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; white-space: nowrap;
        }
        .vmarker__label {
          font-size: 10.5px; font-weight: 700; color: var(--color-ink-950);
          background: var(--color-ember-400); padding: 2px 9px; border-radius: 999px; white-space: nowrap;
          max-width: 112px; overflow: hidden; text-overflow: ellipsis;
        }
        .vpopup .maplibregl-popup-content,
        .repopup .maplibregl-popup-content {
          background: rgba(22, 22, 42, 0.94);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 22px; padding: 12px 14px;
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.5);
        }
        .vpopup .maplibregl-popup-tip, .repopup .maplibregl-popup-tip { border-top-color: rgba(22, 22, 42, 0.94); }
        .vpopup .maplibregl-popup-close-button,
        .repopup .maplibregl-popup-close-button { color: var(--color-mist-300); font-size: 18px; padding: 4px 8px; }
        .vpopup .maplibregl-popup-close-button:hover,
        .repopup .maplibregl-popup-close-button:hover { background: transparent; color: var(--color-mist-050); }
        .vpopup__photo, .repopup__photo { width: 100%; height: 96px; object-fit: cover; border-radius: 14px; margin: -2px 0 8px; display: block; }
        .vpopup__name { font-size: 14px; font-weight: 700; color: var(--color-mist-050); margin: 0; }
        .vpopup__meta { font-size: 12px; color: var(--color-mist-300); margin: 2px 0 0; }
        .vpopup__row, .vpopup__desc { font-size: 12px; color: var(--color-mist-300); margin: 6px 0 0; line-height: 1.4; }
        .vpopup__discount { font-size: 12px; color: #ffc299; font-weight: 700; margin: 6px 0 0; }
        .vpopup__actions { display: flex; gap: 8px; margin-top: 10px; }
        .vpopup__action {
          flex: 1; text-align: center; font-size: 12px; font-weight: 800; text-decoration: none;
          color: var(--color-ink-950); background: linear-gradient(90deg, var(--color-glow-start), var(--color-glow-end));
          padding: 9px 10px; border-radius: 999px;
        }

        /* ── Inmuebles ── */
        .remarker { cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .remarker__badge {
          width: 38px; height: 38px; border-radius: 12px;
          background: #10202e; border: 2px solid #5B9BEF; color: #8db8f5;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
          display: flex; align-items: center; justify-content: center; box-sizing: border-box; transition: transform .15s;
        }
        .remarker:hover .remarker__badge { transform: scale(1.12); }
        .remarker--featured .remarker__badge { box-shadow: 0 0 0 3px rgba(91, 155, 239, 0.3), 0 4px 14px rgba(0, 0, 0, 0.45); }
        .remarker__label {
          font-size: 10.5px; font-weight: 700; color: #cfe2fb; background: rgba(12, 12, 22, 0.88);
          padding: 2px 9px; border-radius: 999px; white-space: nowrap; max-width: 120px; overflow: hidden; text-overflow: ellipsis;
        }
        .repopup__price { font-size: 16px; font-weight: 800; color: #8db8f5; margin: 0; }
        .repopup__name { font-size: 13px; font-weight: 600; color: var(--color-mist-050); margin: 4px 0 0; }
        .repopup__meta { font-size: 12px; color: var(--color-mist-300); margin: 2px 0 0; }
        .repopup__cta { display: block; margin-top: 8px; font-size: 12px; font-weight: 800; color: var(--color-glow-start); text-decoration: none; }
      `}</style>

      <div ref={mapContainer} className="w-full h-full" />

      {/* Botón reubicación — aparece solo cuando el mapa se aleja del usuario */}
      {isOffCenter && userLocation && (
        <button
          onClick={flyToUser}
          className="
            absolute bottom-[300px] right-5 z-20
            glass w-12 h-12 rounded-full flex items-center justify-center
            text-brand-400 hover:text-mist-050
            active:scale-95 transition-all duration-150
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
