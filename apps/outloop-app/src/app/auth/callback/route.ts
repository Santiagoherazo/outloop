import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * `next` viene de un query param controlado por quien arma la URL de login,
 * y se usa para construir el redirect final tras el login. Con la
 * concatenación de string de abajo (`${origin}${redirectTo}`) un valor como
 * `//evil.com` no cambia de host hoy — pero validamos explícitamente que sea
 * un path interno en vez de depender solo de ese detalle de implementación
 * como única defensa contra un open redirect.
 */
function sanitizeNext(next: string | null, fallback: string): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback
  }
  return next
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = sanitizeNext(searchParams.get('next'), '/home')

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=no_code`)
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`)
  }

  await supabase.from('profiles').upsert(
    {
      id: data.user.id,
      display_name:
        data.user.user_metadata?.full_name ??
        data.user.user_metadata?.name ??
        data.user.email?.split('@')[0] ??
        'Usuario',
      avatar_url: data.user.user_metadata?.avatar_url ?? null,
      onboarding_completed: false,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  )

  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarding_completed')
    .eq('id', data.user.id)
    .single()

  const redirectTo = profile?.onboarding_completed ? next : '/step-1'
  return NextResponse.redirect(`${origin}${redirectTo}`)
}
