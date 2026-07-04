import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const PROTECTED = ['/map', '/pin', '/profile', '/friends', '/admin']
const AUTH_ROUTES = ['/login', '/signup']
const ONBOARDING_ROUTES = ['/step-1', '/step-2', '/step-3', '/step-4']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  const isProtected = PROTECTED.some((p) => pathname.startsWith(p))
  const isAuthRoute = AUTH_ROUTES.some((p) => pathname.startsWith(p))
  const isOnboarding = ONBOARDING_ROUTES.some((p) => pathname.startsWith(p))

  // Pass through API routes and OAuth callback without interception
  const isPassThrough = pathname.startsWith('/auth/') || pathname.startsWith('/api/')
  if (!isProtected && !isAuthRoute && !isOnboarding || isPassThrough) {
    return NextResponse.next()
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return NextResponse.next()

  let response = NextResponse.next({ request })

  try {
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    })

    const { data: { user } } = await supabase.auth.getUser()

    // Not logged in → redirect to login
    if (!user && (isProtected || isOnboarding)) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    // Logged in + auth route → go to map
    if (user && isAuthRoute) {
      return NextResponse.redirect(new URL('/map', request.url))
    }

    // Logged in + protected route → check onboarding
    if (user && isProtected) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .single()

      if (!profile?.onboarding_completed) {
        return NextResponse.redirect(new URL('/step-1', request.url))
      }
    }

    // Logged in + onboarding already done → skip to map
    if (user && isOnboarding) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .single()

      if (profile?.onboarding_completed) {
        return NextResponse.redirect(new URL('/map', request.url))
      }
    }

    return response
  } catch (err) {
    console.error('[Outloop proxy] Auth error:', err)
    return NextResponse.next()
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|icons|api/).*)',
  ],
}
