'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { Story } from '@/types'

export function useFriendStories(myUserId?: string) {
  return useQuery({
    queryKey: ['stories', myUserId],
    enabled: !!myUserId,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<Map<string, Story[]>> => {
      const supabase = createClient()

      const { data, error } = await supabase
        .from('stories')
        .select(`
          id, author_id, media_url, media_type, caption,
          expires_at, view_count, created_at,
          author:profiles!stories_author_id_fkey(id, display_name, avatar_url, is_local),
          story_views(viewer_id)
        `)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })

      if (error) throw error

      type StoryRow = Omit<Story, 'viewed'> & {
        story_views: { viewer_id: string }[] | null
      }

      const grouped = new Map<string, Story[]>()

      for (const s of (data ?? []) as unknown as StoryRow[]) {
        const { story_views, ...rest } = s
        const story: Story = {
          ...rest,
          viewed: story_views?.some((v) => v.viewer_id === myUserId) ?? false,
        }
        const arr = grouped.get(s.author_id) ?? []
        arr.push(story)
        grouped.set(s.author_id, arr)
      }

      return grouped
    },
  })
}

export function usePostStory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      mediaUrl,
      mediaType,
      caption,
    }: {
      mediaUrl: string
      mediaType: 'image' | 'video'
      caption?: string
    }) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const { error } = await supabase.from('stories').insert({
        author_id: user.id,
        media_url: mediaUrl,
        media_type: mediaType,
        caption: caption ?? null,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories'] }),
  })
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024   // 8MB
const MAX_VIDEO_BYTES = 30 * 1024 * 1024  // 30MB
const ALLOWED_STORY_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']

export async function uploadStoryMedia(file: File, userId: string): Promise<{ url: string; type: 'image' | 'video' }> {
  if (!ALLOWED_STORY_TYPES.includes(file.type)) {
    throw new Error('Formato no soportado. Usa JPG, PNG, WEBP, MP4 o MOV.')
  }
  const isVideo = file.type.startsWith('video')
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES
  if (file.size > maxBytes) {
    throw new Error(`El archivo es muy pesado (máx. ${Math.round(maxBytes / 1024 / 1024)}MB).`)
  }

  const supabase = createClient()
  const ext = file.name.split('.').pop() ?? 'bin'
  const path = `stories/${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const type = isVideo ? 'video' : 'image'

  const { error } = await supabase.storage
    .from('stories-media')
    .upload(path, file, { cacheControl: '86400', upsert: false })

  if (error) throw new Error(error.message)

  const { data } = supabase.storage.from('stories-media').getPublicUrl(path)
  return { url: data.publicUrl, type }
}

export function useMarkStoryViewed() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (storyId: string) => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      await supabase.from('story_views').upsert(
        { story_id: storyId, viewer_id: user.id },
        { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories'] }),
  })
}

export function useDeleteStory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (storyId: string) => {
      const supabase = createClient()
      const { error } = await supabase.from('stories').delete().eq('id', storyId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories'] }),
  })
}
