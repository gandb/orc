import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, win32 } from 'node:path'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import {
  directoryTodoStatus,
  numberDirectoryTasks,
  type DirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { getSystemCodexHomePath } from '../codex/configuration/homes/codex-home-paths'
import { resolveOpenCodeDatabasePath } from '../opencode/accounts/opencode-data-directory'
import SyncDatabase from '../sqlite/sync-database'
import { readCodexDirectoryTodo } from './codex-directory-todo'

type TaskFile = { path: string; updatedAt: number }

export async function readDirectoryTodo(
  directory: string,
  env = process.env,
  home = homedir()
): Promise<DirectoryTodoTask[]> {
  const posixData = join(home, '.local', 'share')
  const platformData =
    process.platform === 'win32' ? env.LOCALAPPDATA || join(home, 'AppData', 'Local') : posixData
  const data = env.XDG_DATA_HOME || platformData
  const [codex, file] = await Promise.all([
    readCodexDirectoryTodo(env.CODEX_HOME || getSystemCodexHomePath(), directory, env),
    findTaskFile(directory, env, home, posixData, data)
  ])
  if (file && (!codex || file.updatedAt >= codex.updatedAt)) {
    return readTaskFile(file.path)
  }
  return codex?.tasks ?? []
}

async function findTaskFile(
  directory: string,
  env: NodeJS.ProcessEnv,
  home: string,
  posixData: string,
  data: string
): Promise<TaskFile | null> {
  const key = normalizeRuntimePathForComparison(directory)
  const dataHomes = new Set([posixData, data])
  const database = resolveOpenCodeDatabasePath(env, home)
  const databases = new Set(database ? [database] : [])
  if (!env.OPENCODE_DB) {
    databases.add(join(data, 'opencode', 'opencode.db'))
  }
  const sessionFiles = new Set<string>()
  for (const dbPath of databases) {
    for (const id of readOpenCodeSessionIds(dbPath, key)) {
      for (const root of new Set([...dataHomes, dirname(dirname(dbPath))])) {
        sessionFiles.add(join(root, 'opencode-todo', `${id}.json`))
      }
    }
  }

  const legacyKeys = new Set([
    legacyKey(process.platform === 'win32' ? win32.normalize(directory).toLowerCase() : directory),
    legacyKey(directory)
  ])
  for (const root of dataHomes) {
    for (const legacy of legacyKeys) {
      sessionFiles.add(join(root, 'taulukko', 'orca', 'todo', `${legacy}.json`))
    }
  }

  let latest: TaskFile | null = null
  for (const path of sessionFiles) {
    const info = await stat(path).catch((error: unknown) => {
      if (!isDefinitiveAbsence(error)) {
        throw error
      }
      return null
    })
    if (info?.isFile() && (!latest || info.mtimeMs > latest.updatedAt)) {
      latest = { path, updatedAt: info.mtimeMs }
    }
  }
  return latest
}

function legacyKey(directory: string): string {
  return createHash('sha1').update(directory).digest('hex').slice(0, 12)
}

function readOpenCodeSessionIds(database: string, directoryKey: string): string[] {
  let db: SyncDatabase
  try {
    db = new SyncDatabase(database, { readonly: true })
  } catch (error) {
    if (error instanceof Error && 'errcode' in error && error.errcode === 14) {
      return []
    }
    throw error
  }
  try {
    const hasTable = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = ?")
    const ids = new Set<string>()
    db.function('todo_directory_key', (value) =>
      typeof value === 'string' ? normalizeRuntimePathForComparison(value) : null
    )
    for (const table of ['session_v2', 'session']) {
      if (hasTable.get(table)) {
        const matchColumn =
          process.platform === 'win32' ? 'todo_directory_key(directory)' : 'directory'
        for (const { id } of db
          .prepare(`SELECT id FROM ${table} WHERE ${matchColumn} = ?`)
          .iterate(directoryKey)) {
          if (typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id)) {
            ids.add(id)
          }
        }
      }
    }
    return [...ids]
  } finally {
    db.close()
  }
}

async function readTaskFile(path: string): Promise<DirectoryTodoTask[]> {
  const raw = await readFile(path, 'utf8')
  const list: unknown = JSON.parse(raw)
  if (
    typeof list !== 'object' ||
    list === null ||
    !('items' in list) ||
    !Array.isArray(list.items)
  ) {
    throw new Error('Invalid Todo list')
  }
  return numberDirectoryTasks(
    list.items.map((item) => {
      if (!item || typeof item.content !== 'string') {
        throw new Error('Invalid Todo item')
      }
      const depth = Number.isInteger(item.depth) && item.depth >= 0 ? item.depth : 0
      return { content: item.content, status: directoryTodoStatus.parse(item.status), depth }
    })
  )
}
