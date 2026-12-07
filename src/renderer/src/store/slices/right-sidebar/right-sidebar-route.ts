import {
  isStaticRightSidebarTab,
  type ActiveRightSidebarTab,
  type RightSidebarExplorerView
} from '../../../../../shared/ui-chrome/ui-chrome-types'
import { LEGACY_DIRECTORY_TODO_TAB } from '../../../../../shared/workspace/legacy-directory-todo-plugin'
import { isPluginPanelTabKey } from '../../../../../shared/plugins/frames/plugin-tab-key'

export type RightSidebarRoute = {
  rightSidebarTab: ActiveRightSidebarTab
  rightSidebarExplorerView: RightSidebarExplorerView
}

function normalizeRightSidebarExplorerView(view: unknown): RightSidebarExplorerView {
  return view === 'search' ? 'search' : 'files'
}

export type NormalizeRightSidebarRouteOptions = {
  /** Drop keys only for known-uninstalled plugins, retaining disabled/unknown-during-hydration routes; render-time resolveRightSidebarEffectiveTab still guards. */
  installedPluginTabKeys?: ReadonlySet<string>
}

export function normalizeRightSidebarRoute(
  tab: unknown,
  explorerView?: unknown,
  options?: NormalizeRightSidebarRouteOptions
): RightSidebarRoute {
  // Why: older builds persisted Search as a standalone activity tab.
  if (tab === LEGACY_DIRECTORY_TODO_TAB) {
    return { rightSidebarTab: 'todo', rightSidebarExplorerView: 'files' }
  }
  if (tab === 'search') {
    return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'search' }
  }
  // Plugin keys are open-ended; validate shape so restart does not reset valid routes to Explorer.
  if (typeof tab === 'string' && isPluginPanelTabKey(tab)) {
    if (options?.installedPluginTabKeys && !options.installedPluginTabKeys.has(tab)) {
      return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'files' }
    }
    return { rightSidebarTab: tab, rightSidebarExplorerView: 'files' }
  }
  if (isStaticRightSidebarTab(tab) && tab !== 'search' && tab !== 'vault') {
    return {
      rightSidebarTab: tab,
      rightSidebarExplorerView:
        tab === 'explorer' ? normalizeRightSidebarExplorerView(explorerView) : 'files'
    }
  }
  return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'files' }
}
