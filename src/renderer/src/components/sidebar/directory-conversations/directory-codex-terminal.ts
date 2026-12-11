import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'

const RESUME_CODEX = 'codex resume --last'

export async function prepareDirectoryCodexLaunch(directory: string): Promise<string> {
  const [command, todoUrl] = await Promise.all([
    resolveDirectoryCodexCommand(directory),
    window.api.app.getDirectoryTodoMcpUrl(directory)
  ])
  return command.replace(
    /^codex\b/,
    `codex -c mcp_servers.orc_todo.url=${todoUrl} -c mcp_servers.orc_todo.default_tools_approval_mode=approve -c mcp_servers.orc_help.url=${todoUrl}/help -c mcp_servers.orc_help.default_tools_approval_mode=approve`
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
