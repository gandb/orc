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
    const request =
      status === 'pending'
        ? `Cannot return task ${reference(task)} to pending.`
        : `Cannot ${action[status]} task ${reference(task)}.`
    reject(request, blockers)
  }
}

export function validateDirectoryTodoInsertion(
  tasks: readonly SavedDirectoryTodoTask[],
  index: number,
  depth: number
): void {
  const parent = tasks[index - 1]?.number.split('.').slice(0, depth).join('.')
  const blockers = tasks.filter((task, position) =>
    position < index
      ? isClosed(task.status) && `${parent}.`.startsWith(`${task.number}.`)
      : task.status !== 'pending'
  )
  if (blockers.length > 0) {
    reject('Cannot insert a pending task at that position.', blockers)
  }
}

function reject(request: string, blockers: readonly SavedDirectoryTodoTask[]): never {
  const reasons = blockers.map((task) => `Task ${reference(task)} is ${state[task.status]}.`)
  throw new DirectoryTodoBlockedError(
    `${DIRECTORY_TODO_BLOCKED_PREFIX}${request} ${reasons.join(' ')} Nothing was changed.`
  )
}

export function validateDirectoryTodoTree(tasks: readonly SavedDirectoryTodoTask[]): void {
  for (const [index, task] of tasks.entries()) {
    const blockers = tasks.slice(0, index).filter((earlier) => conflicts(earlier, task))
    if (blockers.length > 0) {
      reject(
        `Cannot update the tree with task ${reference(task)} in state ${task.status}.`,
        blockers
      )
    }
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
