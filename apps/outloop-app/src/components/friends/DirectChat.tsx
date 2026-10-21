'use client'

import { useState, useRef, useEffect } from 'react'
import { ArrowLeft, Send, Image as ImageIcon, Clock, Check, CheckCheck, X, Play, MoreVertical, UserX, Home, Plane, MessageCircle, Hourglass } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn, timeAgo } from '@/lib/utils'
import { useDirectMessages, useSendDirectMessage, useUploadDmMedia, useSignedDmMediaUrl } from '@/lib/hooks/useDirectMessages'
import { useBlockUser } from '@/lib/hooks/useFriends'
import { DirectMessage, Profile } from '@/types'

interface DirectChatProps {
  myUserId: string
  friend: Profile
}

export function DirectChat({ myUserId, friend }: DirectChatProps) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [ephemeral, setEphemeral] = useState(false)
  const [preview, setPreview] = useState<{ path: string; localUrl: string; type: 'image' | 'video' } | null>(null)
  const [sending, setSending] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [confirmingBlock, setConfirmingBlock] = useState(false)
  const [fileError, setFileError] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const { messages, isLoading } = useDirectMessages(myUserId, friend.id)
  const sendMsg = useSendDirectMessage()
  const { upload, uploading } = useUploadDmMedia()
  const blockUser = useBlockUser()

  const handleBlock = async () => {
    await blockUser.mutateAsync(friend.id)
    router.back()
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    if ((!text.trim() && !preview) || sending) return
    setSending(true)
    try {
      if (preview) {
        await sendMsg.mutateAsync({
          receiverId: friend.id,
          mediaUrl: preview.path,
          mediaType: preview.type,
          ephemeral,
        })
        URL.revokeObjectURL(preview.localUrl)
        setPreview(null)
      } else {
        await sendMsg.mutateAsync({ receiverId: friend.id, content: text.trim(), ephemeral })
      }
      setText('')
      setEphemeral(false)
    } finally {
      setSending(false)
    }
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileError('')
    try {
      // Preview local con URL.createObjectURL — no depende de una URL
      // de red (el bucket es privado, no hay una URL pública fija que
      // pedir justo después de subir). Se libera con revokeObjectURL
      // al enviar o al cancelar.
      const localUrl = URL.createObjectURL(file)
      const { path, type } = await upload(file, myUserId)
      setPreview({ path, localUrl, type: type as 'image' | 'video' })
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'No se pudo subir el archivo.')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <div className="flex flex-col h-full aurora">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 glass-strong sticky top-0 z-10">
        <button onClick={() => router.back()} className="p-1.5 rounded-xl hover:bg-ink-800">
          <ArrowLeft className="w-5 h-5 text-mist-300" />
        </button>
        <Avatar profile={friend} size="sm" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-mist-050 truncate">{friend.display_name}</p>
          <p className="text-[10px] text-mist-500">{friend.is_local ? <span className="inline-flex items-center gap-1"><Home className="w-3 h-3" />Local</span> : <span className="inline-flex items-center gap-1"><Plane className="w-3 h-3" />Visitante</span>}</p>
        </div>
        <div className="relative">
          <button onClick={() => setShowMenu((s) => !s)} className="p-1.5 rounded-xl hover:bg-ink-800">
            <MoreVertical className="w-5 h-5 text-mist-300" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-ink-800 border border-ink-700 rounded-xl shadow-xl overflow-hidden z-20">
              <button
                onClick={() => { setShowMenu(false); setConfirmingBlock(true) }}
                className="w-full text-left px-4 py-2.5 text-xs text-live-500 hover:bg-ink-700 transition-colors flex items-center gap-2"
              >
                <UserX className="w-3.5 h-3.5" /> Bloquear a {friend.display_name.split(' ')[0]}
              </button>
            </div>
          )}
        </div>
      </div>

      {fileError && (
        <p className="px-4 py-2 text-xs text-live-500 bg-live-500/10 border-b border-ink-800">{fileError}</p>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {isLoading && (
          <div className="flex justify-center py-10">
            <div className="w-6 h-6 border-2 border-accent-400 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!isLoading && messages.length === 0 && (
          <div className="text-center py-12">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full glass flex items-center justify-center text-accent-400"><MessageCircle className="w-6 h-6" /></div>
            <p className="text-sm text-mist-500">¡Empieza la conversación con {friend.display_name}!</p>
          </div>
        )}
        {messages.map(msg => (
          <DmBubble key={msg.id} msg={msg} isOwn={msg.sender_id === myUserId} />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Media preview */}
      {preview && (
        <div className="relative mx-4 mb-2 rounded-2xl overflow-hidden border border-ink-700 bg-ink-950">
          {preview.type === 'image'
            ? <img src={preview.localUrl} className="w-full max-h-48 object-cover" alt="preview" />
            : <video src={preview.localUrl} className="w-full max-h-48 object-cover" muted />}
          <button
            onClick={() => { URL.revokeObjectURL(preview.localUrl); setPreview(null) }}
            className="absolute top-2 right-2 bg-black/50 rounded-full p-1"
          >
            <X className="w-3.5 h-3.5 text-white" />
          </button>
          {uploading && (
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-white/10 p-3 glass-strong">
        {/* Ephemeral toggle */}
        <div className="flex items-center gap-2 mb-2">
          <button
            onClick={() => setEphemeral(!ephemeral)}
            className={cn(
              'flex items-center gap-1 text-[10px] font-medium rounded-full px-2 py-1 transition-colors',
              ephemeral ? 'bg-amber-100 text-amber-700' : 'bg-ink-800 text-mist-500'
            )}
          >
            <Clock className="w-3 h-3" />
            {ephemeral ? 'Efímero (24h)' : 'Permanente'}
          </button>
          <span className="text-[10px] text-mist-500">
            {ephemeral ? 'Se borrará automáticamente' : 'Toca para mensaje efímero'}
          </span>
        </div>

        <div className="flex gap-2 items-end">
          {/* Media buttons */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={handleFile}
          />
          <button
            onClick={() => fileRef.current?.click()}
            aria-label="Adjuntar imagen"
            className="p-2.5 rounded-xl bg-ink-800 hover:bg-ink-700 transition-colors flex-shrink-0"
            disabled={uploading}
          >
            <ImageIcon className="w-4 h-4 text-mist-300" aria-hidden="true" />
          </button>

          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }}
            placeholder="Mensaje..."
            rows={1}
            disabled={!!preview}
            className="flex-1 resize-none rounded-2xl border border-ink-700 bg-ink-800 text-mist-050 placeholder:text-mist-500 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 max-h-24 disabled:bg-ink-950"
          />

          <Button
            onClick={handleSend}
            disabled={(!text.trim() && !preview) || sending || uploading}
            variant="cyan"
            size="sm"
            className="rounded-full h-10 w-10 p-0 flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {confirmingBlock && (
        <ConfirmDialog
          title={`Bloquear a ${friend.display_name}`}
          message="No va a poder ver tus outloops, unirse a ellos, ni mandarte mensajes."
          confirmLabel="Bloquear"
          danger
          onConfirm={() => { setConfirmingBlock(false); handleBlock() }}
          onCancel={() => setConfirmingBlock(false)}
        />
      )}
    </div>
  )
}

function DmBubble({ msg, isOwn }: { msg: DirectMessage; isOwn: boolean }) {
  const [showVideo, setShowVideo] = useState(false)
  const isEphemeral = !!msg.expires_at
  // media_url ahora guarda el PATH dentro del bucket privado dm-media,
  // no una URL pública fija — se resuelve a una signed URL de corta
  // duración acá, en el momento de mostrar el mensaje.
  const { data: signedUrl, isLoading: loadingMedia } = useSignedDmMediaUrl(msg.media_url)

  return (
    <div className={cn('flex', isOwn ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[78%] space-y-1', isOwn ? 'items-end flex flex-col' : '')}>
        {/* Media */}
        {msg.media_url && (
          <div className={cn(
            'rounded-2xl overflow-hidden',
            isOwn ? 'rounded-tr-sm' : 'rounded-tl-sm',
            isEphemeral && 'ring-2 ring-amber-400'
          )}>
            {loadingMedia && (
              <div className="w-[220px] h-[160px] bg-ink-800 animate-pulse" />
            )}
            {!loadingMedia && signedUrl && msg.media_type === 'image' && (
              <img src={signedUrl} className="max-w-[220px] max-h-[280px] object-cover" alt="" />
            )}
            {!loadingMedia && signedUrl && msg.media_type === 'video' && (
              <div className="relative max-w-[220px]">
                <video
                  src={signedUrl}
                  className="max-h-[280px] w-full object-cover"
                  controls={showVideo}
                  muted
                />
                {!showVideo && (
                  <button
                    onClick={() => setShowVideo(true)}
                    className="absolute inset-0 flex items-center justify-center bg-black/30"
                  >
                    <Play className="w-10 h-10 text-white" />
                  </button>
                )}
              </div>
            )}
            {!loadingMedia && !signedUrl && (
              <div className="w-[220px] py-6 flex items-center justify-center text-xs text-mist-500 bg-ink-800">
                No se pudo cargar el archivo
              </div>
            )}
          </div>
        )}

        {/* Text */}
        {msg.content && (
          <div className={cn(
            'rounded-2xl px-3.5 py-2 text-sm',
            isOwn ? 'bg-grad text-ink-950 font-medium rounded-tr-sm' : 'bg-ink-800 text-mist-050 rounded-tl-sm',
            isEphemeral && isOwn && 'bg-amber-500',
            isEphemeral && !isOwn && 'bg-amber-400/15 border border-amber-400/30 text-amber-300'
          )}>
            {isEphemeral && <span className="text-[10px] opacity-70 mb-0.5 flex items-center gap-1"><Hourglass className="w-3 h-3" />Efímero</span>}
            {msg.content}
          </div>
        )}

        {/* Meta */}
        <div className={cn('flex items-center gap-1', isOwn ? 'justify-end' : '')}>
          <span className="text-[10px] text-mist-500">{timeAgo(msg.created_at)}</span>
          {isOwn && (
            msg.seen_at
              ? <span title="Visto"><CheckCheck className="w-3 h-3 text-accent-400" /></span>
              : msg.delivered_at
                ? <span title="Entregado"><CheckCheck className="w-3 h-3 text-mist-500" /></span>
                : <span title="Enviado"><Check className="w-3 h-3 text-mist-500" /></span>
          )}
        </div>
      </div>
    </div>
  )
}
