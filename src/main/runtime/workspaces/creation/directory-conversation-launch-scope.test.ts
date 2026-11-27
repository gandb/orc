import { mkdir, mkdtemp, realpath, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { partialRuntimeStore } from '../../construction/test-context/runtime-store-partial-fixture'

await import('../../construction/test-context/runtime-test-module-registration.spec')
const { OrcaRuntimeService } = await import('../../orca-runtime')
await import('../../construction/test-context/orca-runtime-test-lifecycle.spec')

let root: string
let directory: string

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'orca-directory-conversation-')))
  directory = join(root, 'subfolder with spaces')
  await mkdir(directory)
})

afterEach(async () => {
  if (
    basename(root).startsWith('orca-directory-conversation-') &&
    dirname(root) === (await realpath(tmpdir()))
  ) {
    await rm(root, { recursive: true, force: true })
  }
})

function runtimeWithTrustedDirectories(readDirectories: () => string[]) {
  return new OrcaRuntimeService(
    partialRuntimeStore({
      getRepos: () => [],
      getFolderWorkspaces: () => [],
      getSettings: () => ({ floatingTerminalTrustedCwds: readDirectories() })
    })
  )
}

describe('a conversation launched in a selected directory', () => {
  it('resolves only the exact approved directory, even with no registered workspace', async () => {
    const runtime = runtimeWithTrustedDirectories(() => [directory])
    const id = `directory-conversation:${encodeURIComponent(directory)}`
    await expect(runtime.showTerminalWorkspaceLaunchScope(`id:${id}`)).resolves.toMatchObject({
      id,
      path: directory,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    })
    await expect(runtime.resolveStructuredAgentSessionLocalWorkspacePath(`id:${id}`)).resolves.toBe(
      directory
    )
    await expect(
      runtime.resolveStructuredAgentSessionLocalWorkspacePath(
        `id:directory-conversation:${encodeURIComponent(root)}`
      )
    ).rejects.toThrow('directory_conversation_path_unavailable')
  })

  it('refuses to resolve the saved conversation after the directory is removed', async () => {
    const runtime = runtimeWithTrustedDirectories(() => [directory])
    const id = `directory-conversation:${encodeURIComponent(directory)}`
    await rmdir(directory)
    await expect(
      runtime.resolveStructuredAgentSessionLocalWorkspacePath(`id:${id}`)
    ).rejects.toThrow('directory_conversation_path_unavailable')
  })
})
