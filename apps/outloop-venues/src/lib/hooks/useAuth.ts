'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/shared/supabase/client'

export function useCurrentUser() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [email, setEmail] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null)
      setEmail(data.session?.user.email ?? null)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null)
      setEmail(session?.user.email ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return {
    // undefined = todavía no sabemos (primer chequeo en curso), null = confirmado que no hay sesión
    userId,
    email,
    isLoading: userId === undefined,
  }
}
