import { readdir, realpath } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import type { DirEntry } from '../../../shared/file-listing/directory-entry'
import { sortDirEntries } from '../../../shared/file-listing/file-name-sort'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { isDescendantOrEqualExact } from '../../filesystem/local-file-io/filesystem-path-containment'
import { classifyFilesystemDirectoryEntries } from '../../filesystem/local-file-io/filesystem-symlink-directory-entries'
import { guardWslUncPathAccess } from '../../wsl/filesystem/wsl-unc-access-gate'
import { windowsFsPath } from '../../wsl/filesystem/wsl-unc-drive-fs-path'
import {
  isTrustedConversationDirectory,
  resolveTrustedConversationDirectory
} from './floating-workspace-directory'

export async function resolveDirectoryConversationChildPath(
  root: string,
  candidate: string
): Promise<string> {
  if (!isAbsolute(candidate) || !isDescendantOrEqualExact(resolve(candidate), root)) {
    throw new Error('The path is outside the selected folder.')
  }
  const canonical = resolve(await realpath(windowsFsPath(candidate)))
  if (!isDescendantOrEqualExact(canonical, root)) {
    throw new Error('The path is outside the selected folder.')
  }
  return canonical
}

export async function listDirectoryConversationFiles(
  settings: Pick<GlobalSettings, 'floatingTerminalTrustedCwds' | 'followSymlinkedDirectories'>,
  directory: string,
  listingPath: string,
  wakeWslDistro = false
): Promise<DirEntry[]> {
  if (!isTrustedConversationDirectory(directory, settings)) {
    throw new Error('directory_conversation_path_unavailable')
  }
  return guardWslUncPathAccess(
    directory,
    async () => {
      const root = await resolveTrustedConversationDirectory(directory, settings)
      const authorize = (candidate: string) =>
        resolveDirectoryConversationChildPath(root, candidate)
      const current = await authorize(listingPath)
      const entries = await readdir(windowsFsPath(current), { withFileTypes: true })
      return sortDirEntries(
        await classifyFilesystemDirectoryEntries(
          current,
          entries,
          settings.followSymlinkedDirectories ?? false,
          authorize
        )
      )
    },
    { wake: wakeWslDistro }
  )
}
