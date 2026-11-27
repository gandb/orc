import { useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
import { getWorkspaceStatus } from '../../../../../shared/workspace/status/workspace-statuses'
import type { WorkspaceStatus } from '../../../../../shared/worktree/types'
import {
  directoryConversationId,
  directoryFromConversationSelector
} from '../../../../../shared/workspace/identity/directory-conversation-id'

const STORAGE_PREFIX = 'orca:directory-conversation-status:'
const TERMINAL_PREFIX = 'orca:directory-terminal:'
const FLAGS_PREFIX = 'orca:directory-conversation-flags:'
const UPDATE_EVENT = 'orca:directory-conversation-status-updated'

type DirectoryFlag = 'pinned' | 'sleeping' | 'removed'

function subscribe(listener: () => void): () => void {
  const onStorage = (event: StorageEvent): void => {
    if (
      event.key === null ||
      event.key.startsWith(STORAGE_PREFIX) ||
      event.key.startsWith(TERMINAL_PREFIX) ||
      event.key.startsWith(FLAGS_PREFIX)
    ) {
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(UPDATE_EVENT, listener)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(UPDATE_EVENT, listener)
  }
}

export function moveDirectoryConversation(sessionId: string, status: WorkspaceStatus): void {
  localStorage.setItem(STORAGE_PREFIX + sessionId, status)
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function setDirectoryConversationFlag(
  sessionId: string,
  flag: DirectoryFlag,
  value: boolean
): void {
  const key = FLAGS_PREFIX + sessionId
  const before = localStorage.getItem(key) ?? ''
  const flags = new Set(before.split(',').filter(Boolean))
  if (value) {
    flags.add(flag)
  } else {
    flags.delete(flag)
  }
  const after = [...flags].join(',')
  if (before !== after) {
    localStorage.setItem(key, after)
    window.dispatchEvent(new Event(UPDATE_EVENT))
  }
}

function readSnapshot(prefix: string): string {
  return JSON.stringify(
    Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => [key.slice(prefix.length), localStorage.getItem(key)])
  )
}

function readStatusSnapshot(): string {
  return readSnapshot(STORAGE_PREFIX)
}

function readTerminalSnapshot(): string {
  return readSnapshot(TERMINAL_PREFIX)
}

function readFlagsSnapshot(): string {
  return readSnapshot(FLAGS_PREFIX)
}

export function saveDirectoryTerminal(directory: string, name?: string) {
  const sessionId = directoryConversationId(directory)
  const key = TERMINAL_PREFIX + sessionId
  const currentName = name ?? localStorage.getItem(key) ?? ''
  localStorage.setItem(key, currentName)
  window.dispatchEvent(new Event(UPDATE_EVENT))
  return { sessionId, directory, name: currentName || undefined }
}

export function useSavedDirectoryTerminals() {
  const snapshot = useSyncExternalStore(subscribe, readTerminalSnapshot)
  const entries: [string, string | null][] = JSON.parse(snapshot)
  return entries.flatMap(([sessionId, name]) => {
    const directory = directoryFromConversationSelector(sessionId)
    return directory === null ? [] : [{ sessionId, directory, name: name || undefined }]
  })
}

export function useDirectoryConversationWorkflow() {
  const columns = useAppStore((state) => state.workspaceStatuses)
  const showSleeping = useAppStore((state) => state.showSleepingWorkspaces)
  const snapshot = useSyncExternalStore(subscribe, readStatusSnapshot)
  const flagsSnapshot = useSyncExternalStore(subscribe, readFlagsSnapshot)
  const statuses = new Map<string, WorkspaceStatus | null>(JSON.parse(snapshot))
  const flags = new Map<string, string | null>(JSON.parse(flagsSnapshot))
  const hasFlag = (sessionId: string, flag: DirectoryFlag): boolean =>
    flags.get(sessionId)?.split(',').includes(flag) === true
  return {
    columns,

    statusOf: (sessionId: string): WorkspaceStatus =>
      getWorkspaceStatus({ workspaceStatus: statuses.get(sessionId) ?? undefined }, columns),
    hasFlag,
    isVisible: (sessionId: string): boolean =>
      !hasFlag(sessionId, 'removed') && (showSleeping || !hasFlag(sessionId, 'sleeping'))
  }
}
