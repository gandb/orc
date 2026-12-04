import { resolve } from 'node:path'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { isDescendantOrEqual } from '../../filesystem/local-file-io/filesystem-path-containment'
import { isTrustedConversationDirectory } from './floating-workspace-directory'

type SettingsStore = { getSettings(): Pick<GlobalSettings, 'floatingTerminalTrustedCwds'> }

const activeRoots = new WeakMap<SettingsStore, string>()

export function setDirectoryConversationFileRoot(store: SettingsStore, directory: string | null) {
  if (directory === null) {
    activeRoots.delete(store)
    return
  }
  const root = resolve(directory)
  const home = resolve(getAppEnvironment().getPath('home'))
  if (
    !isTrustedConversationDirectory(directory, store.getSettings()) ||
    (root !== home && isDescendantOrEqual(home, root))
  ) {
    throw new Error('The selected folder is unavailable for file operations.')
  }
  activeRoots.set(store, root)
}

export function getDirectoryConversationFileRoot(store: SettingsStore): string | undefined {
  const directory = activeRoots.get(store)
  return directory && isTrustedConversationDirectory(directory, store.getSettings())
    ? directory
    : undefined
}
