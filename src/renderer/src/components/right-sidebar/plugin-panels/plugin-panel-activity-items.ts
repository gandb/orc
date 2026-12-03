import { Puzzle } from 'lucide-react'
import { LEGACY_DIRECTORY_TODO_TAB } from '../../../../../shared/workspace/legacy-directory-todo-plugin'
import type { ActivePluginPanel } from '@/store/plugins/catalog/plugin-contribution-catalog'
import type { ActivityBarItem } from '../activity-bar/activity-bar-buttons'
import { resolvePluginIconGlyph } from '../../plugins/plugin-icon-glyphs'

type PluginPanelIcon = ActivityBarItem['icon']

export function resolvePluginPanelIcon(iconName: string | undefined): PluginPanelIcon {
  return resolvePluginIconGlyph(iconName, Puzzle)
}

export function getPluginPanelActivityItems(
  panels: ActivePluginPanel[],
  panelErrors: Readonly<Record<string, true>> = {}
): ActivityBarItem[] {
  return panels
    .filter((panel) => panel.tabKey !== LEGACY_DIRECTORY_TODO_TAB)
    .map((panel) => ({
      id: panel.tabKey,
      pluginKey: panel.pluginKey,
      icon: resolvePluginPanelIcon(panel.icon),
      // Manifest titles are plugin-owned and render without app-catalog translation.
      title: panel.title,
      shortcut: '',
      // Plugin panels are app-wide, so a bot's page offers them beside its own tabs.
      onBotPage: true,
      ...(panelErrors[panel.tabKey] ? { statusIndicator: 'failure' as const } : {})
    }))
}
