import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isAuth = pathname.startsWith('/login') || pathname.startsWith('/auth')
  if (isAuth) return NextResponse.next()

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cs) {
          cs.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cs.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return NextResponse.redirect(new URL('/login', request.url))

  const { data: adminRow } = await supabase
    .from('admin_users').select('user_id').eq('user_id', user.id).single()

  if (!adminRow) {
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/login?error=not_admin', request.url))
  }

  // Redirect the root path here instead of letting RootPage redirect during
  // render, which triggers a Next.js/Turbopack dev-mode bug: "Failed to
  // execute 'measure' on 'Performance' ... cannot have a negative time stamp"
  // — https://github.com/vercel/next.js/issues/86060
  if (pathname === '/') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/).*)'],
}
