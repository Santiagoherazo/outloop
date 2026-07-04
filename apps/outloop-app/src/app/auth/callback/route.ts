import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/map'

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=no_code`)
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`)
  }

  // Ensure profile exists — fixes FK violation for OAuth users
  // where trigger on_auth_user_created may not have fired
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

  // Redirect to onboarding if not completed, else to destination
  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarding_completed')
    .eq('id', data.user.id)
    .single()

  const redirectTo = profile?.onboarding_completed ? next : '/step-1'
  return NextResponse.redirect(`${origin}${redirectTo}`)
}
