import { useAppStore } from '@/store/index'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { PTY_SESSION_ID_SEPARATOR } from '../../../../../shared/terminal/pty/lifecycle/pty-session-id-format'

const RESUME_CODEX = 'codex resume --last'

export async function prepareDirectoryCodexLaunch(
  directory: string,
  worktreeId: string
): Promise<string> {
  await stopDirectoryTerminals(worktreeId)
  // Detect saved conversations after terminal writers release their history.
  const [command, todoUrl] = await Promise.all([
    resolveDirectoryCodexCommand(directory),
    window.api.app.getDirectoryTodoMcpUrl(directory)
  ])
  return command.replace(
    /^codex\b/,
    `codex -c mcp_servers.orc_todo.url=${todoUrl} -c mcp_servers.orc_todo.default_tools_approval_mode=approve`
  )
}

async function resolveDirectoryCodexCommand(directory: string): Promise<string> {
  try {
    const { sessions, issues, cancelled } = await window.api.aiVault.listSessions({
      executionHostScope: LOCAL_EXECUTION_HOST_ID,
      scopeOnly: true,
      scopePaths: [directory]
    })
    if (cancelled || issues.some((issue) => issue.agent === 'codex' || issue.kind === 'host')) {
      return RESUME_CODEX
    }
    const folder = normalizeRuntimePathForComparison(directory)
    return sessions.some(
      (session) =>
        session.agent === 'codex' &&
        [session.cwd, ...(session.cwdAliases ?? [])].some(
          (cwd) => cwd && normalizeRuntimePathForComparison(cwd) === folder
        )
    )
      ? RESUME_CODEX
      : 'codex'
  } catch (error) {
    console.warn('[directory-conversation] Codex history lookup failed', error)
    return RESUME_CODEX
  }
}

async function stopDirectoryTerminals(worktreeId: string): Promise<void> {
  const pty = window.api.pty
  const prefix = `${worktreeId}${PTY_SESSION_ID_SEPARATOR}`
  const list = async () =>
    (await pty.listSessions({ connectionId: null })).filter((session) =>
      session.id.startsWith(prefix)
    )
  const requests = (await list()).map((session) => {
    if (
      !session.incarnationId ||
      !session.fencedTermination ||
      session.agentOwnership !== 'absent'
    ) {
      throw new Error('Could not verify ownership of every terminal for this folder.')
    }
    return {
      id: session.id,
      expectedIncarnationId: session.incarnationId,
      requireNoAgentOwner: true,
      requireUnattached: false
    }
  })
  const results = await Promise.allSettled(requests.map((request) => pty.killFenced(request)))
  if (
    results.some((result) => result.status === 'rejected' || result.value.outcome === 'refused')
  ) {
    throw new Error('Could not stop every terminal for this folder. Try opening the folder again.')
  }
  const state = useAppStore.getState()
  for (const tab of state.tabsByWorktree[worktreeId] ?? []) {
    state.closeTab(tab.id, {
      reason: 'user',
      preserveWorktreeSelection: true,
      captureRecentlyClosed: false,
      recordInteraction: false,
      localPtyTeardownOwnedExternally: true
    })
  }
  // Catch a pane that finished starting while the other terminals were stopping.
  if ((await list()).length > 0) {
    throw new Error('A terminal for this folder is still running. Try opening the folder again.')
  }
}
