export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-cyan-500/10 via-ink-950 to-ink-950 flex flex-col">
      {children}
    </div>
  )
}
