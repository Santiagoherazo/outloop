import { redirect } from 'next/navigation'

// Normally middleware already redirects '/' to '/dashboard' (or '/login')
// before this ever renders. This redirect() only fires as a fallback if
// middleware didn't catch it (e.g. Supabase env vars missing).
export default function RootPage() {
  redirect('/dashboard')
}
