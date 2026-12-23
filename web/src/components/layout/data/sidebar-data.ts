import {
  LayoutDashboard,
  Users,
  Boxes,
  Palette,
  Settings,
  KeyRound,
  ScrollText,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'kiro2api',
    email: 'local panel',
    avatar: '/avatars/shadcn.jpg',
  },
  teams: [
    {
      name: 'kiro2api',
      logo: Boxes,
      plan: 'Kiro to Anthropic API',
    },
  ],
  navGroups: [
    {
      title: 'General',
      items: [
        {
          title: 'Dashboard',
          url: '/',
          icon: LayoutDashboard,
        },
        {
          title: 'Accounts',
          url: '/accounts',
          icon: Users,
        },
        {
          title: 'API Keys',
          url: '/keys',
          icon: KeyRound,
        },
        {
          title: 'Logs',
          url: '/logs',
          icon: ScrollText,
        },
        {
          title: 'Models',
          url: '/models',
          icon: Boxes,
        },
      ],
    },
    {
      title: 'Other',
      items: [
        {
          title: 'Settings',
          icon: Settings,
          items: [
            {
              title: 'Appearance',
              url: '/settings/appearance',
              icon: Palette,
            },
          ],
        },
      ],
    },
  ],
}
