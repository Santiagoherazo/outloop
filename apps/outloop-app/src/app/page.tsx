import { redirect } from 'next/navigation'

// Normally the proxy (middleware) already redirects '/' to the right
// destination (login, onboarding, or map) before this ever renders.
// This redirect() only fires as a fallback if the proxy didn't catch it
// (e.g. Supabase env vars missing in a given environment).
export default function Home() {
  redirect('/home')
}
