'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Plus, X, ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Story, Profile } from '@/types'
import { useFriendStories, useMarkStoryViewed, usePostStory, uploadStoryMedia, useDeleteStory } from '@/lib/hooks/useStories'
import { Avatar } from '@/components/ui/Avatar'

interface StoriesBarProps {
  myUserId: string
  myProfile: Profile
}

export function StoriesBar({ myUserId, myProfile }: StoriesBarProps) {
  const { data: storiesMap = new Map() } = useFriendStories(myUserId)
  const postStory = usePostStory()
  const fileRef = useRef<HTMLInputElement>(null)
  const [viewingAuthorId, setViewingAuthorId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const authors = Array.from(storiesMap.entries()).sort(([idA, storiesA]: [string, Story[]], [idB, storiesB]: [string, Story[]]) => {
    if (idA === myUserId) return -1
    if (idB === myUserId) return 1
    const hasUnviewedA = storiesA.some((s: Story) => !s.viewed)
    const hasUnviewedB = storiesB.some((s: Story) => !s.viewed)
    return Number(hasUnviewedB) - Number(hasUnviewedA)
  })

  const handleAddStory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const { url, type } = await uploadStoryMedia(file, myUserId)
      await postStory.mutateAsync({ mediaUrl: url, mediaType: type })
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo subir la historia.')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <>
      {uploadError && (
        <p className="px-4 pt-2 text-xs text-live-500">{uploadError}</p>
      )}
      <div className="flex gap-3 px-4 py-3 overflow-x-auto scrollbar-hide">
        {/* Mi historia */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          <button
            onClick={() => storiesMap.has(myUserId)
              ? setViewingAuthorId(myUserId)
              : fileRef.current?.click()
            }
            className="relative"
            disabled={uploading}
          >
            <div className={cn(
              'w-14 h-14 rounded-full',
              storiesMap.has(myUserId) ? 'presence-ring' : 'ring-2 ring-offset-2 ring-offset-ink-900 ring-ink-700'
            )}>
              <Avatar profile={myProfile} size="lg" className="w-14 h-14" />
            </div>
            {!storiesMap.has(myUserId) && (
              <div className="absolute -bottom-0.5 -right-0.5 bg-accent-500 rounded-full w-5 h-5 flex items-center justify-center border-2 border-ink-900">
                <Plus className="w-3 h-3 text-ink-950" />
              </div>
            )}
            {uploading && (
              <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-mist-050 border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </button>
          <span className="text-[10px] text-mist-500 w-14 text-center truncate">
            {storiesMap.has(myUserId) ? 'Mi historia' : 'Agregar'}
          </span>
        </div>

        {/* Amigos */}
        {authors.filter(([id]) => id !== myUserId).map(([authorId, stories]) => {
          const author = stories[0]?.author
          const hasUnviewed = stories.some((s: Story) => !s.viewed)
          if (!author) return null
          return (
            <div key={authorId} className="flex flex-col items-center gap-1 shrink-0">
              <button onClick={() => setViewingAuthorId(authorId)}>
                <div className={cn(
                  'w-14 h-14 rounded-full',
                  hasUnviewed ? 'presence-ring' : 'ring-2 ring-offset-2 ring-offset-ink-900 ring-ink-700'
                )}>
                  <Avatar profile={author} size="lg" className="w-14 h-14" />
                </div>
              </button>
              <span className="text-[10px] text-mist-500 w-14 text-center truncate">
                {author.display_name.split(' ')[0]}
              </span>
            </div>
          )
        })}
      </div>

      <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={handleAddStory} />

      {viewingAuthorId && (
        <StoryViewer
          stories={storiesMap.get(viewingAuthorId) ?? []}
          onClose={() => setViewingAuthorId(null)}
          myUserId={myUserId}
        />
      )}
    </>
  )
}

function StoryViewer({
  stories,
  onClose,
  myUserId,
}: {
  stories: Story[]
  onClose: () => void
  myUserId: string
}) {
  const [idx, setIdx] = useState(0)
  const markViewed = useMarkStoryViewed()
  const deleteStory = useDeleteStory()
  const story = stories[idx]
  const DURATION = story?.media_type === 'video' ? 15000 : 5000

  const advance = useCallback(() => {
    setIdx(i => (i < stories.length - 1 ? i + 1 : i))
    if (idx >= stories.length - 1) onClose()
  }, [idx, stories.length, onClose])

  // Solo sincroniza con el servidor (marcar como vista) — el timer de
  // la barra de progreso vive aparte, en StoryProgressBar, remontado
  // con key={idx} en vez de resetearse con un setProgress(0) síncrono
  // acá (llamar setState directo en el cuerpo de un efecto dispara
  // renders en cascada innecesarios).
  useEffect(() => {
    if (!story) return
    markViewed.mutate(story.id)
  }, [idx]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!story) return null

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Progress bars */}
      <div className="flex gap-1 px-3 pt-safe pt-3">
        {stories.map((s, i) => (
          <div key={s.id} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
            {i < idx ? (
              <div className="h-full bg-white rounded-full" style={{ width: '100%' }} />
            ) : i === idx ? (
              <StoryProgressBar key={idx} duration={DURATION} onComplete={advance} />
            ) : (
              <div className="h-full bg-white rounded-full" style={{ width: '0%' }} />
            )}
          </div>
        ))}
      </div>

      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3">
        {story.author && <Avatar profile={story.author} size="sm" />}
        <div className="flex-1">
          <p className="text-white text-sm font-semibold">{story.author?.display_name}</p>
          <p className="text-white/60 text-[10px]">{timeAgoStory(story.created_at)}</p>
        </div>
        <div className="flex items-center gap-2">
          {story.view_count > 0 && (
            <span className="text-white/60 text-xs flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> {story.view_count}
            </span>
          )}
          {story.author_id === myUserId && (
            <button
              onClick={() => { deleteStory.mutate(story.id); onClose() }}
              className="text-white/70 hover:text-red-400 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          {story.author_id !== myUserId && (
            <button onClick={onClose} aria-label="Cerrar" className="text-white/70">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Media */}
      <div className="flex-1 relative" onClick={(e) => {
        const x = e.clientX / window.innerWidth
        if (x < 0.35) {
          setIdx(i => Math.max(0, i - 1))
        } else if (x > 0.65) {
          if (idx < stories.length - 1) setIdx(i => i + 1)
          else onClose()
        }
      }}>
        {story.media_type === 'image'
          ? <img src={story.media_url} className="w-full h-full object-contain" alt="" />
          : <video src={story.media_url} className="w-full h-full object-contain" autoPlay muted playsInline />
        }
      </div>

      {/* Caption */}
      {story.caption && (
        <div className="px-4 py-3 pb-safe pb-8">
          <p className="text-white text-sm">{story.caption}</p>
        </div>
      )}

      {/* Nav arrows (desktop/tablet) */}
      {idx > 0 && (
        <button onClick={() => setIdx(i => i - 1)}
          className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-white/60 hover:text-white">
          <ChevronLeft className="w-8 h-8" />
        </button>
      )}
      {idx < stories.length - 1 && (
        <button onClick={() => setIdx(i => i + 1)}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-white/60 hover:text-white">
          <ChevronRight className="w-8 h-8" />
        </button>
      )}
    </div>
  )
}

// Dueño único del intervalo y de su propio `progress` — se remonta con
// key={idx} desde StoryViewer, así que cada historia arranca en 0 de
// forma natural (estado inicial de un componente nuevo), sin necesidad
// de resetearlo a mano con un setState síncrono en un efecto.
function StoryProgressBar({ duration, onComplete }: { duration: number; onComplete: () => void }) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min((elapsed / duration) * 100, 100)
      setProgress(pct)
      if (pct >= 100) onComplete()
    }, 50)
    return () => clearInterval(id)
  }, [duration, onComplete])

  return <div className="h-full bg-white rounded-full transition-none" style={{ width: `${progress}%` }} />
}

function timeAgoStory(date: string): string {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000)
  if (mins < 60) return `hace ${mins}m`
  const hrs = Math.floor(mins / 60)
  return `hace ${hrs}h`
}
