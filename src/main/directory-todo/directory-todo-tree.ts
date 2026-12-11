import type SyncDatabase from '../sqlite/sync-database'
import {
  numberDirectoryTasks,
  type DirectoryTodoMutation,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { DirectoryTodoBlockedError, validateDirectoryTodoTree } from './directory-todo-order'

export function updateDirectoryTodoTree(
  db: SyncDatabase,
  key: string,
  current: SavedDirectoryTodoTask[],
  mutation: Extract<DirectoryTodoMutation, { action: 'update-tree' }>
): void {
  if (JSON.stringify(current) !== JSON.stringify(mutation.expectedTasks)) {
    throw new DirectoryTodoBlockedError(
      'Todo changed since it was read. List tasks again before updating the tree. Nothing was changed.'
    )
  }
  const knownIds = new Set(current.map((task) => task.id))
  const retainedIds = new Set<number>()
  for (const [index, task] of mutation.tasks.entries()) {
    if (task.depth > (index === 0 ? 0 : mutation.tasks[index - 1].depth + 1)) {
      throw new DirectoryTodoBlockedError(
        'A subtask needs a parent at the preceding level. Nothing was changed.'
      )
    }
    if (task.id !== undefined) {
      if (!knownIds.has(task.id) || retainedIds.has(task.id)) {
        throw new DirectoryTodoBlockedError(
          `Task id ${task.id} is unknown in this folder or repeated. Nothing was changed.`
        )
      }
      retainedIds.add(task.id)
    }
  }
  validateDirectoryTodoTree(
    numberDirectoryTasks(
      mutation.tasks.map((task, index) => ({
        ...task,
        id: task.id ?? -(index + 1)
      }))
    )
  )
  const update = db.prepare(
    'UPDATE directory_tasks SET content = ?, status = ?, depth = ?, position = ? WHERE directory = ? AND id = ?'
  )
  const insert = db.prepare(
    'INSERT INTO directory_tasks (directory, content, status, depth, position) VALUES (?, ?, ?, ?, ?)'
  )
  for (const [index, task] of mutation.tasks.entries()) {
    if (task.id === undefined) {
      insert.run(key, task.content, task.status, task.depth, index + 1)
    } else {
      update.run(task.content, task.status, task.depth, index + 1, key, task.id)
    }
  }
  const remove = db.prepare('DELETE FROM directory_tasks WHERE directory = ? AND id = ?')
  for (const task of current) {
    if (!retainedIds.has(task.id)) {
      remove.run(key, task.id)
    }
  }
}
