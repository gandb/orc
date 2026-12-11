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
import { validateDirectoryTodoInsertion, validateDirectoryTodoStatus } from './directory-todo-order'
import { updateDirectoryTodoTree } from './directory-todo-tree'

type AddTask = Extract<DirectoryTodoMutation, { action: 'add' }>

export function createDirectoryTodoStore(profilePath: string) {
  const path = join(profilePath, 'directory-todo.sqlite')

  function list(directory: string): SavedDirectoryTodoTask[] {
    if (!existsSync(path)) {
      return []
    }
    const db = new SyncDatabase(path, { readonly: true, fileMustExist: true })
    try {
      db.exec('BEGIN')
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
          'status TEXT NOT NULL, depth INTEGER NOT NULL, position INTEGER); ' +
          'CREATE INDEX IF NOT EXISTS directory_tasks_by_directory ON directory_tasks(directory, id)'
      )
      if (
        (mutation.action === 'add' || mutation.action === 'update-tree') &&
        !taskColumns(db).some(({ name }) => name === 'position')
      ) {
        db.exec('ALTER TABLE directory_tasks ADD COLUMN position INTEGER')
      }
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
  return readPositionedTasks(db, key).map(({ id, number, content, status }) => ({
    id,
    number,
    content,
    status
  }))
}

function taskColumns(db: SyncDatabase) {
  return db.prepare('PRAGMA table_info(directory_tasks)').all()
}

function readPositionedTasks(db: SyncDatabase, key: string) {
  const columns = taskColumns(db)
  if (columns.length === 0) {
    return []
  }
  // Rows written by a build without explicit positions retain their original ID order.
  const position = columns.some(({ name }) => name === 'position') ? 'COALESCE(position, id)' : 'id'
  const tasks = db
    .prepare(
      `SELECT id, content, status, depth, ${position} AS sort_position
       FROM directory_tasks WHERE directory = ? ORDER BY sort_position, id`
    )
    .all(key)
    .map((row) => ({
      id: Number(row.id),
      content: String(row.content),
      status: directoryTodoStatus.parse(row.status),
      depth: Number(row.depth),
      position: Number(row.sort_position)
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

function addTask(db: SyncDatabase, key: string, mutation: AddTask): void {
  const tasks = readPositionedTasks(db, key)
  const placement = mutation.placement
  let index = tasks.length
  let depth = mutation.depth ?? 0
  if (placement) {
    if (mutation.depth !== undefined) {
      throw new Error('Choose a placement or a depth for the new task')
    }
    const anchorIndex = tasks.findIndex((task) => task.id === placement.id)
    const anchor = tasks[anchorIndex]
    if (!anchor) {
      throw new Error(`Placement task id ${placement.id} was not found in this directory`)
    }
    depth = anchor.number.split('.').length - (placement.relative === 'under' ? 0 : 1)
    if (placement.relative === 'before') {
      index = anchorIndex
    } else {
      const next = tasks.findIndex(
        (task, i) => i > anchorIndex && !task.number.startsWith(`${anchor.number}.`)
      )
      index = next === -1 ? tasks.length : next
    }
  }
  if (depth > (tasks[index - 1]?.number.split('.').length ?? 0)) {
    throw new Error('A subtask needs a parent at the preceding level')
  }
  validateDirectoryTodoInsertion(tasks, index, depth)
  const next = tasks[index]
  if (next) {
    db.prepare(
      'UPDATE directory_tasks SET position = COALESCE(position, id) + 1 ' +
        'WHERE directory = ? AND COALESCE(position, id) >= ?'
    ).run(key, next.position)
  }
  const position = next?.position ?? (tasks.at(-1)?.position ?? 0) + 1
  db.prepare(
    'INSERT INTO directory_tasks (directory, content, status, depth, position) VALUES (?, ?, ?, ?, ?)'
  ).run(key, mutation.content, 'pending', depth, position)
}

function applyMutation(
  db: SyncDatabase,
  key: string,
  mutation: Exclude<DirectoryTodoMutation, { action: 'import' }>
): void {
  switch (mutation.action) {
    case 'update-tree':
      updateDirectoryTodoTree(db, key, readTasks(db, key), mutation)
      return
    case 'add':
      addTask(db, key, mutation)
      return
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
