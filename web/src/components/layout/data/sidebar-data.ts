import {
  LayoutDashboard,
  Users,
  Boxes,
  Palette,
  Settings,
  KeyRound,
  ScrollText,
  Globe,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'kiro2api',
    email: '本地面板',
    avatar: '',
  },
  teams: [
    {
      name: 'kiro2api',
      logo: Boxes,
      plan: 'Kiro 转 Anthropic API',
    },
  ],
  navGroups: [
    {
      title: '导航',
      items: [
        {
          title: '概览',
          url: '/',
          icon: LayoutDashboard,
        },
        {
          title: '账号',
          url: '/accounts',
          icon: Users,
        },
        {
          title: 'API 密钥',
          url: '/keys',
          icon: KeyRound,
        },
        {
          title: '日志',
          url: '/logs',
          icon: ScrollText,
        },
        {
          title: '代理',
          url: '/proxies',
          icon: Globe,
        },
        {
          title: '模型',
          url: '/models',
          icon: Boxes,
        },
      ],
    },
    {
      title: '其他',
      items: [
        {
          title: '设置',
          icon: Settings,
          items: [
            {
              title: '外观',
              url: '/settings/appearance',
              icon: Palette,
            },
          ],
        },
      ],
    },
  ],
}
