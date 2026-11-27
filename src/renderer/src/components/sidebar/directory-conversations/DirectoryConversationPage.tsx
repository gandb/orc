import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import TerminalPane from '@/components/terminal-pane/TerminalPane'
import TabBar from '@/components/tab-bar/TabBar'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { closeTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-actions'
import type { TerminalTabCloseIntent } from '@/components/terminal/tab-lifecycle/terminal-tab-close-intent'
import { useAppStore } from '@/store/index'
import { directoryConversationId } from '../../../../../shared/workspace/identity/directory-conversation-id'
import {
  directoryConversationLabel,
  dismissDirectoryConversation,
  useActiveDirectoryConversation
} from './DirectoryConversations'

export function DirectoryConversationPage(): React.JSX.Element | null {
  const t = useTranslate()
  const conversation = useActiveDirectoryConversation()
  const worktreeId = conversation ? directoryConversationId(conversation.directory) : null
  const tabs = useAppStore((state) => (worktreeId ? state.tabsByWorktree[worktreeId] : undefined))
  const selectedTab = useAppStore((state) =>
    worktreeId ? state.activeTabIdByWorktree[worktreeId] : undefined
  )
  const expandedPaneByTabId = useAppStore((state) => state.expandedPaneByTabId)
  if (!conversation || !worktreeId || !tabs?.length) {
    return null
  }
  const { directory, sessionId } = conversation
  const activeTabId = tabs.find((tab) => tab.id === selectedTab)?.id ?? tabs[0].id
  const closeTerminal = (
    tabId: string,
    reason: TerminalTabCloseIntent,
    lifecyclePtyId?: string
  ): void => {
    closeTerminalTab(tabId, {
      reason,
      lifecyclePtyId,
      preserveWorktreeSelection: true,
      onClosed: () => {
        if (!useAppStore.getState().tabsByWorktree[worktreeId]?.length) {
          dismissDirectoryConversation(sessionId)
        }
      }
    })
  }
  const createTerminal = (shell?: string): void => {
    const state = useAppStore.getState()
    const tab = state.createTab(worktreeId, undefined, shell, { startupCwd: directory })
    state.setActiveTabForWorktree(worktreeId, tab.id)
    focusTerminalTabSurface(tab.id)
  }
  const closeRelativeTabs = (tabId: string, direction: 'left' | 'right' | 'others'): void => {
    const index = tabs.findIndex((tab) => tab.id === tabId)
    if (index === -1) {
      return
    }
    const candidates =
      direction === 'left'
        ? tabs.slice(0, index)
        : direction === 'right'
          ? tabs.slice(index + 1)
          : tabs.filter((tab) => tab.id !== tabId)
    for (const tab of candidates) {
      closeTerminal(tab.id, 'user')
    }
  }
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-directory-conversation-page="">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-medium">
            {directoryConversationLabel(conversation)}
          </h1>
          <p className="truncate text-xs text-muted-foreground" title={conversation.directory}>
            {conversation.directory}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t(
            'auto.components.sidebar.directoryConversation.close',
            'Close folder conversation view'
          )}
          onClick={() => dismissDirectoryConversation()}
        >
          <X className="size-4" />
        </Button>
      </header>
      <div className="flex h-9 shrink-0 border-b border-border" data-directory-terminal-tabs="">
        <TabBar
          tabs={tabs}
          activeTabId={activeTabId}
          worktreeId={worktreeId}
          expandedPaneByTabId={expandedPaneByTabId}
          terminalOnly
          showAgentLaunchItems={false}
          onActivate={(tabId) => {
            useAppStore.getState().setActiveTabForWorktree(worktreeId, tabId)
            focusTerminalTabSurface(tabId)
          }}
          onClose={(tabId) => closeTerminal(tabId, 'user')}
          onCloseOthers={(tabId) => closeRelativeTabs(tabId, 'others')}
          onCloseToRight={(tabId) => closeRelativeTabs(tabId, 'right')}
          onCloseToLeft={(tabId) => closeRelativeTabs(tabId, 'left')}
          onNewTerminalTab={createTerminal}
          onNewTerminalWithShell={createTerminal}
          onSetCustomTitle={useAppStore.getState().setTabCustomTitle}
          onSetTabColor={useAppStore.getState().setTabColor}
          onTogglePaneExpand={(tabId) =>
            useAppStore.getState().setTabPaneExpanded(tabId, !expandedPaneByTabId[tabId])
          }
        />
      </div>
      <div className="relative min-h-0 min-w-0 flex-1">
        {tabs.map((tab) => {
          const active = tab.id === activeTabId
          return (
            <div key={tab.id} className={active ? 'absolute inset-0' : 'hidden'}>
              <TerminalPane
                key={tab.generation ?? 0}
                tabId={tab.id}
                worktreeId={worktreeId}
                cwd={directory}
                isActive={active}
                isVisible={active}
                isWorktreeActive
                showSplitButton={false}
                onPtyExit={(ptyId) => closeTerminal(tab.id, 'pty-exit', ptyId)}
                onCloseTab={(reason) => closeTerminal(tab.id, reason)}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
