'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Image as ImageIcon, Upload, Clock, Trash2 } from 'lucide-react'
import { Spinner, Button, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseSiteSettingsRepository } from '@/modules/site-settings/infrastructure/SupabaseSiteSettingsRepository'
import { GetSiteSettings, UpdateSiteSettings } from '@/modules/site-settings/application'
import type { SiteSettings } from '@outloop/domain'

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
const ALLOWED_FAVICON_TYPES = [...ALLOWED_IMAGE_TYPES, 'image/x-icon']
const MAX_BYTES = 2 * 1024 * 1024

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseSiteSettingsRepository(supabase)
  return {
    repo,
    getSiteSettings: new GetSiteSettings(repo),
    updateSiteSettings: new UpdateSiteSettings(repo),
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Nunca editada'
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function SettingsPage() {
  const deps = useDeps()

  const { data: settings, isLoading } = useQuery({
    queryKey: ['admin', 'site-settings'],
    queryFn: () => deps.getSiteSettings.execute(),
  })

  if (isLoading) {
    return <div className="py-20"><Spinner /></div>
  }
  if (!settings) return null

  // key={settings.updatedAt} en vez de un useEffect que sincroniza el
  // formulario cada vez que cambian `settings`: así el estado local
  // (siteName, tagline, etc.) se inicializa directo desde las props al
  // montar, sin setState síncrono dentro de un efecto. Cuando se
  // guarda un cambio, invalidateQueries trae un `settings` con
  // updatedAt distinto → React remonta el formulario con los valores
  // ya persistidos (que son los mismos que el usuario acababa de
  // escribir, así que no se pierde nada).
  return <SettingsForm key={settings.updatedAt ?? 'new'} initialSettings={settings} deps={deps} />
}

function SettingsForm({
  initialSettings,
  deps,
}: {
  initialSettings: SiteSettings
  deps: ReturnType<typeof useDeps>
}) {
  const qc = useQueryClient()

  const [siteName, setSiteName] = useState(initialSettings.siteName)
  const [tagline, setTagline] = useState(initialSettings.tagline ?? '')
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail ?? '')
  const [contactPhone, setContactPhone] = useState(initialSettings.contactPhone ?? '')
  const [primaryColor, setPrimaryColor] = useState(initialSettings.primaryColor ?? '')
  const [logoUrl, setLogoUrl] = useState<string | null>(initialSettings.logoUrl)
  const [faviconUrl, setFaviconUrl] = useState<string | null>(initialSettings.faviconUrl)
  const [formError, setFormError] = useState('')
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingFavicon, setUploadingFavicon] = useState(false)

  const update = useMutation({
    mutationFn: (updates: Parameters<typeof deps.updateSiteSettings.execute>[0]) =>
      deps.updateSiteSettings.execute(updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'site-settings'] })
      setFormError('')
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const handleUpload = async (kind: 'logo' | 'favicon', file: File) => {
    const allowed = kind === 'favicon' ? ALLOWED_FAVICON_TYPES : ALLOWED_IMAGE_TYPES
    if (!allowed.includes(file.type)) {
      setFormError('Formato no soportado. Usa JPG, PNG, WEBP o SVG.')
      return
    }
    if (file.size > MAX_BYTES) {
      setFormError('El archivo es muy pesado (máx. 2MB).')
      return
    }

    setFormError('')
    const setUploading = kind === 'logo' ? setUploadingLogo : setUploadingFavicon
    setUploading(true)
    try {
      const url = await deps.repo.uploadAsset(kind, file)
      if (kind === 'logo') setLogoUrl(url)
      else setFaviconUrl(url)
      await deps.updateSiteSettings.execute(kind === 'logo' ? { logoUrl: url } : { faviconUrl: url })
      qc.invalidateQueries({ queryKey: ['admin', 'site-settings'] })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al subir el archivo')
    } finally {
      setUploading(false)
    }
  }

  const removeAsset = (kind: 'logo' | 'favicon') => {
    if (kind === 'logo') setLogoUrl(null)
    else setFaviconUrl(null)
    update.mutate(kind === 'logo' ? { logoUrl: null } : { faviconUrl: null })
  }

  const save = () => {
    setFormError('')
    update.mutate({
      siteName,
      tagline: tagline.trim() || null,
      supportEmail: supportEmail.trim() || null,
      contactPhone: contactPhone.trim() || null,
      primaryColor: primaryColor.trim() || null,
    })
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-mist-050">Configuración</h1>
        <p className="text-sm text-mist-500 mt-0.5">
          Logo, nombre y datos básicos del sitio — los cambios se publican al instante en la
          app y la web, sin necesidad de un nuevo deploy.
        </p>
      </div>

      {/* Identidad de marca */}
      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-mist-050">Identidad</h2>
          {initialSettings.updatedAt && (
            <span className="flex items-center gap-1.5 text-xs text-mist-500">
              <Clock className="w-3.5 h-3.5" />
              {formatDate(initialSettings.updatedAt)}
            </span>
          )}
        </div>

        {/* Logo */}
        <div>
          <label className="text-xs font-medium text-mist-300 mb-1.5 block">Logo</label>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-ink-800 border border-ink-700 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl
                ? <img src={logoUrl} alt="Logo" className="w-full h-full object-contain p-1.5" />
                : <ImageIcon className="w-6 h-6 text-mist-500" />
              }
            </div>
            <div className="flex-1 space-y-1.5">
              <label className="inline-flex">
                <input
                  type="file"
                  accept={ALLOWED_IMAGE_TYPES.join(',')}
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload('logo', f); e.target.value = '' }}
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-xl px-3 py-2 cursor-pointer transition-colors">
                  {uploadingLogo
                    ? <span className="w-3.5 h-3.5 border-2 border-mist-050 border-t-transparent rounded-full animate-spin" />
                    : <Upload className="w-3.5 h-3.5" />
                  }
                  {logoUrl ? 'Reemplazar logo' : 'Subir logo'}
                </span>
              </label>
              {logoUrl && (
                <button onClick={() => removeAsset('logo')} className="ml-2 inline-flex items-center gap-1 text-xs text-mist-500 hover:text-live-500 transition-colors">
                  <Trash2 className="w-3 h-3" /> Quitar
                </button>
              )}
              <p className="text-[11px] text-mist-500">PNG, JPG, WEBP o SVG · máx. 2MB. Se usa en login, registro y como ícono de la app.</p>
            </div>
          </div>
        </div>

        {/* Favicon */}
        <div>
          <label className="text-xs font-medium text-mist-300 mb-1.5 block">Favicon</label>
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-ink-800 border border-ink-700 flex items-center justify-center overflow-hidden shrink-0">
              {faviconUrl
                ? <img src={faviconUrl} alt="Favicon" className="w-full h-full object-contain p-1" />
                : <ImageIcon className="w-4 h-4 text-mist-500" />
              }
            </div>
            <div className="flex-1 space-y-1.5">
              <label className="inline-flex">
                <input
                  type="file"
                  accept={ALLOWED_FAVICON_TYPES.join(',')}
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload('favicon', f); e.target.value = '' }}
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-ink-800 hover:bg-ink-700 text-mist-050 rounded-xl px-3 py-2 cursor-pointer transition-colors">
                  {uploadingFavicon
                    ? <span className="w-3.5 h-3.5 border-2 border-mist-050 border-t-transparent rounded-full animate-spin" />
                    : <Upload className="w-3.5 h-3.5" />
                  }
                  {faviconUrl ? 'Reemplazar favicon' : 'Subir favicon'}
                </span>
              </label>
              {faviconUrl && (
                <button onClick={() => removeAsset('favicon')} className="ml-2 inline-flex items-center gap-1 text-xs text-mist-500 hover:text-live-500 transition-colors">
                  <Trash2 className="w-3 h-3" /> Quitar
                </button>
              )}
              <p className="text-[11px] text-mist-500">ICO, PNG o SVG cuadrado · máx. 2MB.</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-ink-800">
          <Input label="Nombre del sitio" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
          <Input label="Color de acento (hex)" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} placeholder="#FFD23F" />
        </div>

        <div>
          <label className="text-sm font-medium text-mist-300 mb-1.5 block">Tagline</label>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Conecta con personas que vibran igual"
            className="w-full h-11 rounded-xl border border-ink-700 bg-ink-800 px-3.5 py-2.5 text-sm text-mist-050 placeholder-mist-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Contacto */}
      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-mist-050">Contacto</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Correo de soporte" type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="soporte@tudominio.com" />
          <Input label="Teléfono de contacto" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+57 300 000 0000" />
        </div>
      </div>

      {formError && <p className="text-xs text-live-500">{formError}</p>}

      <div className="flex justify-end">
        <Button onClick={save} loading={update.isPending}>Guardar cambios</Button>
      </div>
    </div>
  )
}
