export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen aurora flex flex-col">
      {children}
    </div>
  )
}
