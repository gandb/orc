import { useEffect, useRef, useState } from 'react'
import { FolderPlus, Moon, SquareTerminal } from 'lucide-react'
import { toast } from 'sonner'
import { create } from 'zustand'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { prepareDirectoryCodexLaunch } from './directory-codex-terminal'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { structuredChatShownName } from '@/runtime/native-chat/naming/structured-chat-shown-name'
import StatusIndicator from '../workspace-card/surface/StatusIndicator'
import { DirectoryConversationActions } from './DirectoryConversationActions'
import {
  saveDirectoryTerminal,
  setDirectoryConversationFlag,
  useDirectoryConversationWorkflow,
  useSavedDirectoryTerminals
} from './directory-conversation-workflow'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { isWebRuntimeSessionActive } from '@/runtime/web-session-tabs-sync/identity/web-runtime-session-environment'
import {
  directoryConversationId,
  directoryFromConversationSelector
} from '../../../../../shared/workspace/identity/directory-conversation-id'
import type { AgentSessionStatusSummary } from '../../../../../shared/agent-session/agent-session-wire'

export const DIRECTORY_CONVERSATION_TARGET = { kind: 'local' } as const

type DirectoryConversation = {
  sessionId: string
  directory: string
  legacyChat?: true
  name?: string
}

const selection = create<{ active: DirectoryConversation | null }>(() => ({ active: null }))
const pendingDirectoryOpens = new Map<string, Promise<void>>()

export function useActiveDirectoryConversation(): DirectoryConversation | null {
  return selection((state) => state.active)
}

export function dismissDirectoryConversation(sessionId?: string): void {
  if (sessionId === undefined || selection.getState().active?.sessionId === sessionId) {
    selection.setState({ active: null })
  }
}

function showDirectoryConversation(conversation: DirectoryConversation): Promise<void> {
  const { directory } = conversation
  const pending = pendingDirectoryOpens.get(directory)
  if (pending) {
    return pending
  }
  const open = openDirectoryConversation(conversation).finally(() =>
    pendingDirectoryOpens.delete(directory)
  )
  pendingDirectoryOpens.set(directory, open)
  return open
}

async function openDirectoryConversation(conversation: DirectoryConversation): Promise<void> {
  const { directory } = conversation
  const cwd = await window.api.app.getFloatingTerminalCwd({ path: directory, requireTrusted: true })
  if (cwd !== directory) {
    throw new Error('The selected folder is no longer available.')
  }
  const worktreeId = directoryConversationId(directory)
  const state = useAppStore.getState()
  if (
    !state.tabsByWorktree[worktreeId]?.length &&
    !state.browserTabsByWorktree[worktreeId]?.length &&
    !state.openFiles.some((file) => file.worktreeId === worktreeId)
  ) {
    const command = await prepareDirectoryCodexLaunch(directory)
    const tab = state.createTab(worktreeId, undefined, undefined, {
      startupCwd: directory,
      launchAgent: 'codex',
      quickCommandLabel: 'Codex',
      activate: false,
      recordInteraction: false,
      pendingStartup: {
        command,
        launchAgent: 'codex',
        startupCommandDelivery: 'shell-ready'
      }
    })
    state.setActiveTabForWorktree(worktreeId, tab.id)
    state.setActiveTabType('terminal', worktreeId)
  }
  setDirectoryConversationFlag(conversation.sessionId, 'sleeping', false)
  setDirectoryConversationFlag(conversation.sessionId, 'removed', false)
  const previousDirectory = selection.getState().active?.directory
  const keepExplorer =
    previousDirectory !== undefined &&
    state.rightSidebarOpen &&
    state.rightSidebarTab === 'explorer'
  const enteringDirectory =
    state.activeView !== 'terminal' ||
    state.activeWorktreeId !== null ||
    previousDirectory !== directory
  state.setActiveWorktree(null)
  state.setActiveView('terminal')
  selection.setState({ active: conversation })
  if (enteringDirectory) {
    if (!keepExplorer) {
      state.setRightSidebarTab('todo')
    }
    state.setRightSidebarOpen(true)
  }
}

function closeDirectoryTerminals(
  conversation: DirectoryConversation,
  flag: 'sleeping' | 'removed'
): void {
  setDirectoryConversationFlag(conversation.sessionId, flag, true)
  const state = useAppStore.getState()
  for (const tab of state.tabsByWorktree[directoryConversationId(conversation.directory)] ?? []) {
    state.closeTab(tab.id, {
      reason: 'user',
      preserveWorktreeSelection: true,
      recordInteraction: false,
      captureRecentlyClosed: false
    })
  }
  if (selection.getState().active?.directory === conversation.directory) {
    dismissDirectoryConversation()
  }
}

async function renameDirectoryConversation(
  conversation: DirectoryConversation,
  name: string
): Promise<boolean> {
  const result = conversation.legacyChat
    ? await callRuntimeRpc<{ name: string | null }>(
        DIRECTORY_CONVERSATION_TARGET,
        'agentSession.rename',
        { sessionId: conversation.sessionId, name }
      )
    : saveDirectoryTerminal(conversation.directory, name)
  if (!result.name) {
    return false
  }
  updateActiveConversationName(conversation.sessionId, result.name)
  return true
}

function updateActiveConversationName(sessionId: string, name: string | undefined): void {
  const { active } = selection.getState()
  if (active?.sessionId === sessionId && active.name !== name) {
    selection.setState({ active: { ...active, name } })
  }
}

function conversationFromStatus(
  status: AgentSessionStatusSummary,
  name: string | null
): DirectoryConversation | null {
  const directory = directoryFromConversationSelector(status.workspaceId)
  return directory === null
    ? null
    : {
        sessionId: status.sessionId,
        directory,
        legacyChat: true,
        name: name ?? status.conversationName
      }
}

export function directoryConversationLabel(conversation: DirectoryConversation): string {
  return (
    conversation.name ||
    conversation.directory.split(/[\\/]/).findLast(Boolean) ||
    conversation.directory
  )
}

export function useDirectoryConversations(visible = true): readonly DirectoryConversation[] {
  const environmentId = useAppStore((state) => state.settings?.activeRuntimeEnvironmentId)
  const enabled = visible && !isWebRuntimeSessionActive(environmentId)
  const [conversations, setConversations] = useState<DirectoryConversation[]>([])
  const savedTerminals = useSavedDirectoryTerminals()
  const active = useActiveDirectoryConversation()
  useEffect(() => {
    if (!enabled) {
      return
    }
    const feed = getStructuredAgentSessionStatusFeed(DIRECTORY_CONVERSATION_TARGET)
    const refresh = (): void => {
      const rows = [...feed.getSnapshot().values()].sort((a, b) => b.updatedAt - a.updatedAt)
      const resolved = rows.flatMap(
        (status) =>
          conversationFromStatus(status, structuredChatShownName(feed, status.sessionId)) ?? []
      )
      setConversations(resolved)
      const activeId = selection.getState().active?.sessionId
      const named = resolved.find((conversation) => conversation.sessionId === activeId)
      if (named) {
        updateActiveConversationName(named.sessionId, named.name)
      }
    }
    const unsubscribe = feed.subscribe(refresh)
    const deactivate = feed.activate()
    refresh()
    return () => {
      unsubscribe()
      deactivate()
    }
  }, [enabled])
  if (!enabled) {
    return []
  }
  const rows: DirectoryConversation[] = [...savedTerminals, ...conversations]
  return active && !rows.some(({ sessionId }) => sessionId === active.sessionId)
    ? [active, ...rows]
    : rows
}

export function DirectoryConversationRows({
  rows,
  onOpen
}: {
  rows: readonly DirectoryConversation[]
  onOpen: () => void
}): React.JSX.Element {
  const active = useActiveDirectoryConversation()
  const workflow = useDirectoryConversationWorkflow()
  const tabsByWorktree = useAppStore((state) => state.tabsByWorktree)
  const t = useTranslate()
  return (
    <ul className="space-y-0.5" data-directory-conversations="">
      {rows.map((conversation) => {
        const { sessionId, directory } = conversation
        const pinned = workflow.hasFlag(sessionId, 'pinned')
        const sleeping = workflow.hasFlag(sessionId, 'sleeping')
        const running = tabsByWorktree[directoryConversationId(directory)]?.some((tab) => tab.ptyId)
        return (
          <li key={conversation.sessionId} className="flex items-center gap-1">
            <DirectoryConversationActions
              sessionId={sessionId}
              label={directoryConversationLabel(conversation)}
              status={workflow.statusOf(sessionId)}
              columns={workflow.columns}
              pinned={pinned}
              sleeping={sleeping}
              onRename={(name) => renameDirectoryConversation(conversation, name)}
              onSleep={() => closeDirectoryTerminals(conversation, 'sleeping')}
              onTogglePin={() => setDirectoryConversationFlag(sessionId, 'pinned', !pinned)}
              onRemove={() => closeDirectoryTerminals(conversation, 'removed')}
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-current={active?.sessionId === conversation.sessionId ? 'true' : undefined}
                title={conversation.directory}
                className="min-w-0 flex-1 justify-start gap-2 text-left aria-current:bg-accent"
                onClick={() => {
                  void showDirectoryConversation(conversation)
                    .then(onOpen)
                    .catch((error: unknown) => {
                      toast.error(
                        t(
                          'auto.components.sidebar.directoryConversation.failed',
                          'Could not open the folder conversation.'
                        ),
                        { description: error instanceof Error ? error.message : String(error) }
                      )
                    })
                }}
              >
                {sleeping ? (
                  <Moon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className="truncate">{directoryConversationLabel(conversation)}</span>
              </Button>
              {running && !sleeping ? (
                <StatusIndicator
                  status="active"
                  role="img"
                  aria-label={t(
                    'auto.components.sidebar.directoryConversation.running',
                    'Terminal running'
                  )}
                />
              ) : null}
            </DirectoryConversationActions>
          </li>
        )
      })}
    </ul>
  )
}

export function DirectoryConversationSidebar({
  onOpen
}: {
  onOpen: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const environmentId = useAppStore((state) => state.settings?.activeRuntimeEnvironmentId)
  const local = !isWebRuntimeSessionActive(environmentId)
  const rows = useDirectoryConversations(local)
  const workflow = useDirectoryConversationWorkflow()
  const opening = useRef(false)
  const [busy, setBusy] = useState(false)

  async function pickAndOpen(): Promise<void> {
    if (opening.current) {
      return
    }
    opening.current = true
    setBusy(true)
    try {
      const directory = await window.api.app.pickFloatingWorkspaceDirectory()
      if (directory !== null) {
        const conversation =
          rows.find((row) => row.directory === directory) ?? saveDirectoryTerminal(directory)
        await showDirectoryConversation(conversation)
        onOpen()
      }
    } catch (error) {
      toast.error(
        t(
          'auto.components.sidebar.directoryConversation.failed',
          'Could not open the folder conversation.'
        ),
        {
          description: error instanceof Error ? error.message : String(error)
        }
      )
    } finally {
      opening.current = false
      setBusy(false)
    }
  }

  if (!local) {
    return null
  }
  const visible = rows.filter(({ sessionId }) => workflow.isVisible(sessionId))
  const pinned = visible.filter(({ sessionId }) => workflow.hasFlag(sessionId, 'pinned'))
  return (
    <section className="shrink-0 border-b border-border px-2 py-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={busy}
        className="w-full justify-start gap-2"
        onClick={() => void pickAndOpen()}
      >
        <FolderPlus className="size-4" />
        {t('auto.components.sidebar.directoryConversation.openCodex', 'Open Codex in folder')}
      </Button>
      {pinned.length > 0 ? (
        <div data-directory-conversation-pinned="">
          <h2 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
            {t('auto.components.sidebar.directoryConversation.pinned', 'Pinned')}
          </h2>
          <DirectoryConversationRows rows={pinned} onOpen={onOpen} />
        </div>
      ) : null}
      {workflow.columns.flatMap(({ id, label }) => {
        const inPhase = visible.filter(
          ({ sessionId }) =>
            !workflow.hasFlag(sessionId, 'pinned') && workflow.statusOf(sessionId) === id
        )
        return inPhase.length === 0
          ? []
          : [
              <div key={id} data-directory-conversation-sidebar-status={id}>
                <h2 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                  {label}
                </h2>
                <DirectoryConversationRows rows={inPhase} onOpen={onOpen} />
              </div>
            ]
      })}
    </section>
  )
}
