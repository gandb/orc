import { Suspense, useCallback } from 'react'
import { X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import TerminalPane from '@/components/terminal-pane/TerminalPane'
import TabBar from '@/components/tab-bar/TabBar'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { closeTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-actions'
import type { TerminalTabCloseIntent } from '@/components/terminal/tab-lifecycle/terminal-tab-close-intent'
import { useAppStore } from '@/store/index'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { registerBrowserOverlaySlotViewport } from '@/components/browser-pane/host-guest/viewport/browser-page-viewport'
import { DeferredBrowserContent } from '@/components/browser-pane/assemble-chrome/DeferredBrowserContent'
import type { BrowserWorkspace } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
import {
  directoryConversationId,
  directoryFromConversationSelector
} from '../../../../../shared/workspace/identity/directory-conversation-id'
import {
  directoryConversationLabel,
  dismissDirectoryConversation,
  useActiveDirectoryConversation
} from './DirectoryConversations'

const EditorPanel = lazyWithRetry(() => import('@/components/editor/EditorPanel'))
const BrowserPane = lazyWithRetry(
  () => import('@/components/browser-pane/assemble-chrome/browser-workspace-pane')
)
const NO_TERMINAL_TABS: TerminalTab[] = []

function DirectoryBrowserTab({
  tab,
  active
}: {
  tab: BrowserWorkspace
  active: boolean
}): React.JSX.Element {
  const setViewport = useCallback(
    (node: HTMLDivElement | null) => registerBrowserOverlaySlotViewport(tab.id, node),
    [tab.id]
  )
  return (
    <div className={active ? 'absolute inset-0 flex min-h-0 flex-col overflow-clip' : 'hidden'}>
      <div ref={setViewport} className="absolute inset-0 flex min-h-0 flex-col" />
      <DeferredBrowserContent mountEligible={active}>
        <BrowserPane browserTab={tab} isActive={active} />
      </DeferredBrowserContent>
    </div>
  )
}

export function DirectoryConversationPage(): React.JSX.Element | null {
  const t = useTranslate()
  const conversation = useActiveDirectoryConversation()
  const worktreeId = conversation ? directoryConversationId(conversation.directory) : null
  const tabs = useAppStore(
    (state) => (worktreeId && state.tabsByWorktree[worktreeId]) || NO_TERMINAL_TABS
  )
  const folderTabs = useAppStore((state) => state.tabsByWorktree)
  const selectedTab = useAppStore((state) =>
    worktreeId ? state.activeTabIdByWorktree[worktreeId] : undefined
  )
  const expandedPaneByTabId = useAppStore((state) => state.expandedPaneByTabId)
  const editorFiles = useAppStore(
    useShallow((state) => state.openFiles.filter((file) => file.worktreeId === worktreeId))
  )
  const browserTabs = useAppStore((state) =>
    worktreeId ? state.browserTabsByWorktree[worktreeId] : undefined
  )
  const activeFileId = useAppStore((state) =>
    worktreeId ? (state.activeFileIdByWorktree[worktreeId] ?? null) : null
  )
  const activeBrowserTabId = useAppStore((state) =>
    worktreeId ? (state.activeBrowserTabIdByWorktree[worktreeId] ?? null) : null
  )
  const selectedTabType = useAppStore((state) =>
    worktreeId ? state.activeTabTypeByWorktree[worktreeId] : undefined
  )
  if (!conversation || !worktreeId) {
    return null
  }
  const { directory } = conversation
  const activeTabId = tabs.find((tab) => tab.id === selectedTab)?.id ?? tabs[0]?.id ?? null
  const activeBrowser = browserTabs?.find((tab) => tab.id === activeBrowserTabId)
  const activeTabType =
    selectedTabType === 'editor' && editorFiles.some((file) => file.id === activeFileId)
      ? 'editor'
      : selectedTabType === 'browser' && activeBrowser
        ? 'browser'
        : 'terminal'
  const closeTerminal = (
    tabId: string,
    reason: TerminalTabCloseIntent,
    lifecyclePtyId?: string,
    ownerId = worktreeId
  ): void => {
    closeTerminalTab(tabId, {
      reason,
      lifecyclePtyId,
      preserveWorktreeSelection: true,
      onClosed: () => {
        const state = useAppStore.getState()
        if (
          ownerId === worktreeId &&
          !state.tabsByWorktree[worktreeId]?.length &&
          !state.browserTabsByWorktree[worktreeId]?.length &&
          !state.openFiles.some((file) => file.worktreeId === worktreeId)
        ) {
          dismissDirectoryConversation(conversation.sessionId)
        }
      }
    })
  }
  const createTerminal = (shell?: string): void => {
    const state = useAppStore.getState()
    const tab = state.createTab(worktreeId, undefined, shell, { startupCwd: directory })
    state.setActiveTabForWorktree(worktreeId, tab.id)
    state.setActiveTabType('terminal', worktreeId)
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
          activeTabType={activeTabType}
          editorFiles={editorFiles}
          activeFileId={activeFileId}
          onActivateFile={(fileId) => useAppStore.getState().setActiveFile(fileId, worktreeId)}
          onCloseFile={(fileId) => useAppStore.getState().closeFile(fileId)}
          browserTabs={browserTabs}
          activeBrowserTabId={activeBrowserTabId}
          onActivateBrowserTab={(tabId) =>
            useAppStore.getState().setActiveBrowserTab(tabId, worktreeId)
          }
          onCloseBrowserTab={(tabId) => useAppStore.getState().closeBrowserTab(tabId)}
          onActivate={(tabId) => {
            const state = useAppStore.getState()
            state.setActiveTabForWorktree(worktreeId, tabId)
            state.setActiveTabType('terminal', worktreeId)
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
        {Object.entries(folderTabs).flatMap(([ownerId, ownerTabs]) => {
          const ownerDirectory = directoryFromConversationSelector(ownerId)
          if (!ownerDirectory) {
            return []
          }
          return ownerTabs.map((tab) => {
            const active =
              ownerId === worktreeId && activeTabType === 'terminal' && tab.id === activeTabId
            return (
              <div key={tab.id} className={active ? 'absolute inset-0' : 'hidden'}>
                <TerminalPane
                  key={tab.generation ?? 0}
                  tabId={tab.id}
                  worktreeId={ownerId}
                  cwd={tab.startupCwd ?? ownerDirectory}
                  isActive={active}
                  isVisible={active}
                  isWorktreeActive={ownerId === worktreeId}
                  showSplitButton={false}
                  onPtyExit={(ptyId) => closeTerminal(tab.id, 'pty-exit', ptyId, ownerId)}
                  onCloseTab={(reason) => closeTerminal(tab.id, reason, undefined, ownerId)}
                />
              </div>
            )
          })
        })}
        <Suspense fallback={null}>
          {activeTabType === 'editor' && (
            <div className="absolute inset-0 flex min-h-0 flex-col">
              <EditorPanel activeFileId={activeFileId} />
            </div>
          )}
          {browserTabs?.map((tab) => (
            <DirectoryBrowserTab
              key={tab.id}
              tab={tab}
              active={activeTabType === 'browser' && tab.id === activeBrowserTabId}
            />
          ))}
        </Suspense>
      </div>
    </div>
  )
}
