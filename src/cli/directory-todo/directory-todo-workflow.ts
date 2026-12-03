import type {
  DirectoryTodoMutation,
  SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { RuntimeClientError } from '../runtime/connection/types'

export type ListTodoTasks = () => SavedDirectoryTodoTask[]

type TodoActions = {
  list: ListTodoTasks
  mutate: (mutation: DirectoryTodoMutation) => Promise<SavedDirectoryTodoTask[]>
}

export function findTodoByNumber(tasks: readonly SavedDirectoryTodoTask[], number: string) {
  const task = tasks.find((item) => item.number === number)
  if (!task) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Task ${number} was not found. Run orca todo list.`
    )
  }
  return task
}

export async function advanceTodo(number: string, todo: TodoActions) {
  let tasks = todo.list()
  const current = findTodoByNumber(tasks, number)
  if (current.status !== 'in_progress' && current.status !== 'completed') {
    throw new RuntimeClientError(
      'invalid_argument',
      `Task ${number} must be in progress to advance.`
    )
  }
  if (current.status !== 'completed') {
    tasks = await todo.mutate({ action: 'status', id: current.id, status: 'completed' })
  }
  const completed = tasks.find((task) => task.id === current.id)
  if (completed?.status !== 'completed') {
    throw new RuntimeClientError(
      'todo_advance_failed',
      `Could not confirm completion of task ${number}.`
    )
  }

  const parentOf = (task: SavedDirectoryTodoTask): string =>
    task.number.split('.').slice(0, -1).join('.')
  const parent = parentOf(completed)
  const next = tasks
    .slice(tasks.indexOf(completed) + 1)
    .find(
      (task) =>
        parentOf(task) === parent && (task.status === 'pending' || task.status === 'in_progress')
    )
  if (!next || next.status === 'in_progress') {
    return { completed, active: next ?? null }
  }

  try {
    tasks = await todo.mutate({ action: 'status', id: next.id, status: 'in_progress' })
    const active = tasks.find((task) => task.id === next.id)
    if (active?.status !== 'in_progress') {
      throw new Error(`Could not confirm activation of task ${next.number}.`)
    }
    return { completed, active }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new RuntimeClientError(
      'todo_advance_failed',
      `Task ${completed.number} is completed. ${reason}`,
      {
        completed,
        next
      }
    )
  }
}
