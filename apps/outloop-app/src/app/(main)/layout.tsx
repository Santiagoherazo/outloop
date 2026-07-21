import { NotificationBell } from '@/shared/components/NotificationBell'

export const dynamic = 'force-dynamic'

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <NotificationBell />
      {children}
    </>
  )
}
