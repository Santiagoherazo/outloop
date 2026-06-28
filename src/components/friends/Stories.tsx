'use client'

import { useState, useRef, useEffect } from 'react'
import { Plus, X, ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Story, Profile } from '@/types'
import { useFriendStories, useMarkStoryViewed, usePostStory, uploadStoryMedia, useDeleteStory } from '@/lib/hooks/useStories'
import { Avatar } from '@/components/ui/Avatar'

// ─── Stories Bar (fila horizontal) ────────────────────────────────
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

  // Ordenar: los no vistos primero, luego propios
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
    try {
      const { url, type } = await uploadStoryMedia(file)
      await postStory.mutateAsync({ mediaUrl: url, mediaType: type })
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <>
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
              'w-14 h-14 rounded-full ring-2 ring-offset-2',
              storiesMap.has(myUserId) ? 'ring-teal-500' : 'ring-zinc-300'
            )}>
              <Avatar profile={myProfile} size="lg" className="w-14 h-14" />
            </div>
            {!storiesMap.has(myUserId) && (
              <div className="absolute -bottom-0.5 -right-0.5 bg-teal-500 rounded-full w-5 h-5 flex items-center justify-center border-2 border-white">
                <Plus className="w-3 h-3 text-white" />
              </div>
            )}
            {uploading && (
              <div className="absolute inset-0 bg-black/30 rounded-full flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </button>
          <span className="text-[10px] text-zinc-500 w-14 text-center truncate">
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
                  'w-14 h-14 rounded-full ring-2 ring-offset-2',
                  hasUnviewed ? 'ring-teal-500' : 'ring-zinc-200'
                )}>
                  <Avatar profile={author} size="lg" className="w-14 h-14" />
                </div>
              </button>
              <span className="text-[10px] text-zinc-500 w-14 text-center truncate">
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

// ─── Visor de historias (fullscreen) ──────────────────────────────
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
  const [progress, setProgress] = useState(0)
  const markViewed = useMarkStoryViewed()
  const deleteStory = useDeleteStory()
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const story = stories[idx]
  const DURATION = story?.media_type === 'video' ? 15000 : 5000

  // Auto-advance + progress bar
  useEffect(() => {
    if (!story) return
    markViewed.mutate(story.id)
    setProgress(0)

    const start = Date.now()
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min((elapsed / DURATION) * 100, 100)
      setProgress(pct)
      if (pct >= 100) {
        if (idx < stories.length - 1) {
          setIdx(i => i + 1)
        } else {
          onClose()
        }
      }
    }, 50)

    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [idx]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!story) return null

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Progress bars */}
      <div className="flex gap-1 px-3 pt-safe pt-3">
        {stories.map((s, i) => (
          <div key={s.id} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-none"
              style={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%' }}
            />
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
            <button onClick={onClose} className="text-white/70">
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

function timeAgoStory(date: string): string {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000)
  if (mins < 60) return `hace ${mins}m`
  const hrs = Math.floor(mins / 60)
  return `hace ${hrs}h`
}
