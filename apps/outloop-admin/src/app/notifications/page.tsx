'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, Send, Trash2, Users, User as UserIcon, Search, Image as ImageIcon, X } from 'lucide-react'
import { Badge, Button, Spinner, EmptyState, Input } from '@outloop/ui'
import { createClient } from '@/shared/supabase/client'
import { SupabaseNotificationRepository, type ProfileSearchResult } from '@/modules/notifications/infrastructure/SupabaseNotificationRepository'
import { ListNotifications, SendNotification, DeleteNotification } from '@/modules/notifications/application'
import type { NotificationTargetType } from '@outloop/domain'

function useDeps() {
  const supabase = createClient()
  const repo = new SupabaseNotificationRepository(supabase)
  return {
    repo,
    listNotifications: new ListNotifications(repo),
    sendNotification: new SendNotification(repo),
    deleteNotification: new DeleteNotification(repo),
  }
}

const emptyForm = { title: '', body: '', targetType: 'all' as NotificationTargetType }

export default function NotificationsPage() {
  const deps = useDeps()
  const qc = useQueryClient()
  const [form, setForm] = useState(emptyForm)
  const [userQuery, setUserQuery] = useState('')
  const [userResults, setUserResults] = useState<ProfileSearchResult[]>([])
  const [selectedUser, setSelectedUser] = useState<ProfileSearchResult | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState('')
  const [searching, setSearching] = useState(false)

  const { data: notifications, isLoading } = useQuery({
    queryKey: ['admin', 'notifications'],
    queryFn: () => deps.listNotifications.execute(),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin', 'notifications'] })

  const sendMut = useMutation({
    mutationFn: async () => {
      let imageUrl: string | null = null
      if (imageFile) {
        setUploadingImage(true)
        try {
          imageUrl = await deps.repo.uploadImage(imageFile, imageFile.name)
        } finally {
          setUploadingImage(false)
        }
      }
      return deps.sendNotification.execute({
        title: form.title,
        body: form.body,
        imageUrl,
        targetType: form.targetType,
        targetUserId: form.targetType === 'user' ? selectedUser?.id : null,
      })
    },
    onSuccess: () => {
      invalidate()
      setForm(emptyForm)
      setSelectedUser(null)
      setUserQuery('')
      setUserResults([])
      setImageFile(null)
      setError('')
    },
    onError: (e: Error) => setError(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deps.deleteNotification.execute(id),
    onSuccess: invalidate,
  })

  async function onUserSearchChange(value: string) {
    setUserQuery(value)
    setSelectedUser(null)
    if (value.trim().length < 2) { setUserResults([]); return }
    setSearching(true)
    try {
      const results = await deps.repo.searchProfiles(value)
      setUserResults(results)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-mist-050 flex items-center gap-2">
          <Bell className="w-6 h-6 text-brand-400" /> Notificaciones
        </h1>
        <p className="text-sm text-mist-500 mt-0.5 max-w-2xl">
          Envía una notificación a todos los usuarios o a uno en particular. Queda visible in-app
          de inmediato (Realtime) — no es push nativo del sistema operativo, así que solo la verá
          quien tenga la app abierta o la abra después.
        </p>
      </div>

      <div className="bg-ink-900 rounded-2xl border border-ink-800 p-5 space-y-4">
        <Input
          label="Título"
          value={form.title}
          maxLength={120}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="Ej. Nueva función disponible"
        />

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-mist-300">Mensaje</label>
          <textarea
            value={form.body}
            maxLength={500}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            rows={3}
            placeholder="Ej. Ya puedes crear comunidades desde tu perfil."
            className="w-full rounded-xl border bg-ink-800 px-3.5 py-2.5 text-sm border-ink-700 placeholder-mist-500 text-mist-050 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-mist-300">Imagen (opcional)</label>
          {imageFile ? (
            <div className="flex items-center gap-3 bg-ink-800 border border-ink-700 rounded-xl p-2.5">
              <img src={URL.createObjectURL(imageFile)} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />
              <p className="text-xs text-mist-400 truncate flex-1">{imageFile.name}</p>
              <button onClick={() => setImageFile(null)} aria-label="Quitar imagen" className="text-mist-500 hover:text-live-500 shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-ink-700 px-3.5 py-3 text-sm text-mist-500 hover:text-mist-300 hover:border-mist-500 cursor-pointer transition-colors">
              <ImageIcon className="w-4 h-4" /> Subir imagen (JPG, PNG o WEBP, máx. 5MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) {
                    if (f.size > 5 * 1024 * 1024) {
                      setError('La imagen no puede pesar más de 5MB')
                    } else {
                      setError('')
                      setImageFile(f)
                    }
                  }
                  e.target.value = ''
                }}
              />
            </label>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-mist-300">Destinatario</label>
          <div className="flex gap-2">
            <button
              onClick={() => setForm((f) => ({ ...f, targetType: 'all' }))}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                form.targetType === 'all'
                  ? 'bg-brand-500 border-brand-500 text-white'
                  : 'bg-ink-800 border-ink-700 text-mist-300 hover:text-mist-050'
              }`}
            >
              <Users className="w-4 h-4" /> Todos los usuarios
            </button>
            <button
              onClick={() => setForm((f) => ({ ...f, targetType: 'user' }))}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                form.targetType === 'user'
                  ? 'bg-brand-500 border-brand-500 text-white'
                  : 'bg-ink-800 border-ink-700 text-mist-300 hover:text-mist-050'
              }`}
            >
              <UserIcon className="w-4 h-4" /> Un usuario
            </button>
          </div>
        </div>

        {form.targetType === 'user' && (
          <div className="space-y-1.5 relative">
            <Input
              label="Buscar usuario"
              value={userQuery}
              onChange={(e) => onUserSearchChange(e.target.value)}
              placeholder="Nombre o @usuario"
              leftIcon={<Search className="w-4 h-4" />}
            />
            {selectedUser && (
              <p className="text-xs text-brand-400">
                Seleccionado: {selectedUser.displayName} {selectedUser.username && `(@${selectedUser.username})`}
              </p>
            )}
            {!selectedUser && userResults.length > 0 && (
              <div className="absolute z-10 w-full bg-ink-800 border border-ink-700 rounded-xl overflow-hidden shadow-lg">
                {userResults.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => { setSelectedUser(u); setUserQuery(u.displayName); setUserResults([]) }}
                    className="w-full text-left px-3.5 py-2.5 text-sm text-mist-100 hover:bg-ink-700 flex items-center gap-2"
                  >
                    {u.displayName} {u.username && <span className="text-mist-500">@{u.username}</span>}
                  </button>
                ))}
              </div>
            )}
            {!selectedUser && !searching && userQuery.trim().length >= 2 && userResults.length === 0 && (
              <p className="text-xs text-mist-500">Sin resultados</p>
            )}
          </div>
        )}

        {error && <p className="text-sm text-live-500">{error}</p>}

        <Button
          onClick={() => sendMut.mutate()}
          disabled={sendMut.isPending || uploadingImage || !form.title.trim() || !form.body.trim() || (form.targetType === 'user' && !selectedUser)}
        >
          <Send className="w-4 h-4" /> {uploadingImage ? 'Subiendo imagen…' : sendMut.isPending ? 'Enviando…' : 'Enviar notificación'}
        </Button>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-mist-050 mb-3">Historial</h2>
        {isLoading ? (
          <div className="py-14"><Spinner /></div>
        ) : (notifications ?? []).length === 0 ? (
          <EmptyState icon="🔔" title="Sin notificaciones todavía" description="Envía la primera desde el formulario de arriba." />
        ) : (
          <div className="space-y-2">
            {(notifications ?? []).map((n) => (
              <div key={n.id} className="bg-ink-900 rounded-xl border border-ink-800 p-4 flex items-start justify-between gap-4">
                {n.imageUrl && (
                  <img src={n.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-mist-050">{n.title}</p>
                    <Badge variant={n.targetType === 'all' ? 'success' : 'warning'}>
                      {n.targetType === 'all' ? 'Todos' : 'Usuario específico'}
                    </Badge>
                  </div>
                  <p className="text-sm text-mist-400 mt-1">{n.body}</p>
                  <p className="text-[11px] text-mist-500 mt-1.5">
                    {new Date(n.createdAt).toLocaleString('es-CO')}
                  </p>
                </div>
                <button
                  onClick={() => deleteMut.mutate(n.id)}
                  className="text-mist-500 hover:text-live-500 shrink-0"
                  aria-label="Eliminar"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
