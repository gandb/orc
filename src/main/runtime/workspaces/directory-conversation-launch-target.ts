import type { RuntimeStore } from '../construction/runtime-store-contract'
import type { ResolvedTerminalWorkspaceLaunchTarget } from '../terminal/launch/terminal-workspace-launch-target'
import {
  directoryConversationId,
  directoryFromConversationSelector
} from '../../../shared/workspace/identity/directory-conversation-id'
import { resolveTrustedConversationDirectory } from '../../ipc/worktrees/floating-workspace-directory'

export function resolveDirectoryConversationLaunchTarget(
  selector: string,
  readSettings: RuntimeStore['getSettings']
): Promise<ResolvedTerminalWorkspaceLaunchTarget> | null {
  const directory = directoryFromConversationSelector(selector)
  if (directory === null) {
    return null
  }
  return resolveTrustedConversationDirectory(directory, readSettings()).then((path) => ({
    scope: {
      id: directoryConversationId(path),
      path,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    },
    managedWorktree: null
  }))
}
