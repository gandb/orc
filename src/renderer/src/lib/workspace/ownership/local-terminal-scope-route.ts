import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { directoryFromConversationSelector } from '../../../../../shared/workspace/identity/directory-conversation-id'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import type { WorktreeOperationRoute } from './worktree-operation-route'

export function getFloatingWorkspaceOperationRoute(
  worktreeId: string
): WorktreeOperationRoute | null {
  return worktreeId === FLOATING_TERMINAL_WORKTREE_ID
    ? { executionHostId: LOCAL_EXECUTION_HOST_ID, runtimeEnvironmentId: null }
    : null
}

export function getDirectoryConversationOperationRoute(
  worktreeId: string
): WorktreeOperationRoute | null {
  return directoryFromConversationSelector(worktreeId)
    ? { executionHostId: LOCAL_EXECUTION_HOST_ID, runtimeEnvironmentId: null }
    : null
}
