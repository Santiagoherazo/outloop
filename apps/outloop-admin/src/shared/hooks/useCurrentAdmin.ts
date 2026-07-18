'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/shared/supabase/client'

interface CurrentAdmin {
  id: string
  displayName: string
  avatarUrl: string | null
  email: string | null
}

export function useCurrentAdmin() {
  const [admin, setAdmin] = useState<CurrentAdmin | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      const user = data.user
      if (!user) { setLoading(false); return }
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name, avatar_url')
        .eq('id', user.id)
        .single()
      setAdmin({
        id: user.id,
        displayName: profile?.display_name ?? user.email?.split('@')[0] ?? 'Admin',
        avatarUrl: profile?.avatar_url ?? null,
        email: user.email ?? null,
      })
      setLoading(false)
    })
  }, [])

  return { admin, loading }
}
