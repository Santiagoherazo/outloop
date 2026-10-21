import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const PROTECTED = ['/home', '/map', '/pin', '/profile', '/friends', '/admin']
const AUTH_ROUTES = ['/login', '/signup']
const ONBOARDING_ROUTES = ['/step-1', '/step-2', '/step-3', '/step-4']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Treat the root path as protected so the redirect happens here instead of
  // inside the Home page component render (avoids a Next.js/Turbopack dev bug:
  // "Failed to execute 'measure' on 'Performance' ... cannot have a negative
  // time stamp" — https://github.com/vercel/next.js/issues/86060 — triggered
  // by page components that call redirect() with no other render output).
  const isRoot = pathname === '/'
  const isProtected = isRoot || PROTECTED.some((p) => pathname.startsWith(p))
  const isAuthRoute = AUTH_ROUTES.some((p) => pathname.startsWith(p))
  const isOnboarding = ONBOARDING_ROUTES.some((p) => pathname.startsWith(p))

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

    if (!user && (isProtected || isOnboarding)) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    if (user && isAuthRoute) {
      return NextResponse.redirect(new URL('/home', request.url))
    }

    if (user && isProtected) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .single()

      if (!profile?.onboarding_completed) {
        return NextResponse.redirect(new URL('/step-1', request.url))
      }

      if (isRoot) {
        return NextResponse.redirect(new URL('/home', request.url))
      }
    }

    if (user && isOnboarding) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarding_completed')
        .eq('id', user.id)
        .single()

      if (profile?.onboarding_completed) {
        return NextResponse.redirect(new URL('/home', request.url))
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
