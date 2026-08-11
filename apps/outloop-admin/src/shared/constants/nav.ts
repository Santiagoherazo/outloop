import {
  LayoutDashboard, Users, MapPin, Building2,
  Flag, ToggleLeft, ShieldCheck, LifeBuoy, DollarSign, Rocket, Ticket, FileText, Settings, Users2,
  Tags, Sparkles, Smartphone, Bell, Megaphone, Activity,
} from 'lucide-react'

export const ADMIN_NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/users',     label: 'Usuarios',  icon: Users },
  { href: '/pins',      label: 'Outloops',  icon: MapPin },
  { href: '/venues',    label: 'Venues',    icon: Building2 },
  { href: '/categories', label: 'Categorías', icon: Tags },
  { href: '/billing',   label: 'Planes y servicios', icon: DollarSign },
  { href: '/experiences', label: 'Experiences', icon: Ticket },
  { href: '/experience-groups', label: 'Grupos recurrentes', icon: Users2 },
  { href: '/communities', label: 'Comunidades', icon: Sparkles },
  { href: '/ad-campaigns', label: 'Publicidad', icon: Megaphone },
  { href: '/notifications', label: 'Notificaciones', icon: Bell },
  { href: '/reports',   label: 'Reportes',  icon: Flag },
  { href: '/support',   label: 'Soporte',   icon: LifeBuoy },
  { href: '/modules',   label: 'Módulos',   icon: ToggleLeft },
  { href: '/monitoring', label: 'Monitoreo', icon: Activity },
  { href: '/policies',  label: 'Políticas', icon: FileText },
  { href: '/releases',  label: 'Versiones', icon: Rocket },
  { href: '/app-icon',  label: 'Ícono de la app', icon: Smartphone },
  { href: '/admin-users', label: 'Administradores', icon: ShieldCheck },
  { href: '/settings',  label: 'Configuración', icon: Settings },
] as const
