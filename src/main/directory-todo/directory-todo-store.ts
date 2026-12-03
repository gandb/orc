import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import {
  directoryTodoStatus,
  numberDirectoryTasks,
  type DirectoryTodoMutation,
  type DirectoryTodoTask,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import SyncDatabase from '../sqlite/sync-database'
import { readDirectoryTodo } from './directory-todo'
import { validateDirectoryTodoStatus } from './directory-todo-order'

export function createDirectoryTodoStore(profilePath: string) {
  const path = join(profilePath, 'directory-todo.sqlite')

  function list(directory: string): SavedDirectoryTodoTask[] {
    if (!existsSync(path)) {
      return []
    }
    const db = new SyncDatabase(path, { readonly: true, fileMustExist: true })
    try {
      return readTasks(db, normalizeRuntimePathForComparison(directory))
    } finally {
      db.close()
    }
  }

  async function mutate(
    directory: string,
    mutation: DirectoryTodoMutation
  ): Promise<SavedDirectoryTodoTask[]> {
    const key = normalizeRuntimePathForComparison(directory)
    const imported = mutation.action === 'import' ? await readDirectoryTodo(directory) : []
    const db = new SyncDatabase(path, { timeout: 500 })
    try {
      db.exec('BEGIN IMMEDIATE')
      db.exec(
        'CREATE TABLE IF NOT EXISTS directory_tasks (' +
          'id INTEGER PRIMARY KEY AUTOINCREMENT, directory TEXT NOT NULL, content TEXT NOT NULL, ' +
          'status TEXT NOT NULL, depth INTEGER NOT NULL); ' +
          'CREATE INDEX IF NOT EXISTS directory_tasks_by_directory ON directory_tasks(directory, id)'
      )
      if (mutation.action === 'import') {
        copyIntoEmptyDirectory(db, key, imported)
      } else {
        applyMutation(db, key, mutation)
      }
      const updated = readTasks(db, key)
      db.exec('COMMIT')
      return updated
    } finally {
      db.close()
    }
  }

  return { list, mutate }
}

function readTasks(db: SyncDatabase, key: string): SavedDirectoryTodoTask[] {
  if (!db.prepare("SELECT name FROM sqlite_schema WHERE name = 'directory_tasks'").get()) {
    return []
  }
  const tasks = db
    .prepare(
      'SELECT id, content, status, depth FROM directory_tasks WHERE directory = ? ORDER BY id'
    )
    .all(key)
    .map((row) => ({
      id: Number(row.id),
      content: String(row.content),
      status: directoryTodoStatus.parse(row.status),
      depth: Number(row.depth)
    }))
  return numberDirectoryTasks(tasks)
}

function copyIntoEmptyDirectory(
  db: SyncDatabase,
  key: string,
  imported: DirectoryTodoTask[]
): void {
  if (db.prepare('SELECT id FROM directory_tasks WHERE directory = ? LIMIT 1').get(key)) {
    throw new Error('Can only import into an empty task list')
  }
  const insert = db.prepare(
    'INSERT INTO directory_tasks (directory, content, status, depth) VALUES (?, ?, ?, ?)'
  )
  for (const task of imported) {
    insert.run(key, task.content, task.status, task.number.split('.').length - 1)
  }
}

function applyMutation(
  db: SyncDatabase,
  key: string,
  mutation: Exclude<DirectoryTodoMutation, { action: 'import' }>
): void {
  switch (mutation.action) {
    case 'add': {
      const depth = mutation.depth ?? 0
      if (depth > 0) {
        const previous = readTasks(db, key).at(-1)
        if (!previous || depth > previous.number.split('.').length) {
          throw new Error('A subtask needs a parent at the preceding level')
        }
      }
      db.prepare(
        'INSERT INTO directory_tasks (directory, content, status, depth) VALUES (?, ?, ?, ?)'
      ).run(key, mutation.content, 'pending', depth)
      return
    }
    case 'rename':
      db.prepare('UPDATE directory_tasks SET content = ? WHERE directory = ? AND id = ?').run(
        mutation.content,
        key,
        mutation.id
      )
      return
    case 'status':
      validateDirectoryTodoStatus(readTasks(db, key), mutation.id, mutation.status)
      db.prepare('UPDATE directory_tasks SET status = ? WHERE directory = ? AND id = ?').run(
        mutation.status,
        key,
        mutation.id
      )
      return
    case 'remove':
      db.prepare('DELETE FROM directory_tasks WHERE directory = ? AND id = ?').run(key, mutation.id)
  }
}
