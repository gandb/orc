import {
  DIRECTORY_TODO_BLOCKED_PREFIX,
  type DirectoryTodoStatus,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'

const action = {
  pending: 'return to pending',
  in_progress: 'start',
  completed: 'complete',
  cancelled: 'cancel'
} as const

const state = {
  pending: 'still pending',
  in_progress: 'still in progress',
  completed: 'already completed',
  cancelled: 'already cancelled'
} as const

export class DirectoryTodoBlockedError extends Error {}

export function validateDirectoryTodoStatus(
  tasks: readonly SavedDirectoryTodoTask[],
  id: number,
  status: DirectoryTodoStatus
): void {
  const index = tasks.findIndex((task) => task.id === id)
  const task = tasks[index]
  if (!task || task.status === status) {
    return
  }

  const updated = { ...task, status }
  const blockers = tasks.filter((other, position) => {
    if (position === index) {
      return false
    }
    return position < index ? conflicts(other, updated) : conflicts(updated, other)
  })
  if (blockers.length > 0) {
    const reasons = blockers.map(
      (blocker) => `Task ${reference(blocker)} is ${state[blocker.status]}.`
    )
    const request =
      status === 'pending'
        ? `Cannot return task ${reference(task)} to pending.`
        : `Cannot ${action[status]} task ${reference(task)}.`
    throw new DirectoryTodoBlockedError(
      `${DIRECTORY_TODO_BLOCKED_PREFIX}${request} ${reasons.join(' ')} Nothing was changed.`
    )
  }
}

function reference(task: SavedDirectoryTodoTask): string {
  return `${task.number} (id ${task.id})`
}

function isClosed(status: DirectoryTodoStatus): boolean {
  return status === 'completed' || status === 'cancelled'
}

function conflicts(earlier: SavedDirectoryTodoTask, later: SavedDirectoryTodoTask): boolean {
  if (later.number.startsWith(`${earlier.number}.`)) {
    return (
      (earlier.status === 'pending' && later.status !== 'pending') ||
      (isClosed(earlier.status) && !isClosed(later.status))
    )
  }
  return !isClosed(earlier.status) && later.status !== 'pending'
}
