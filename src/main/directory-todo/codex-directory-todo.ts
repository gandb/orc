import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import { normalizeNativeChatTaskList } from '../../shared/native-chat/input/task-lists/native-chat-task-list'
import type { DirectoryTodoTask } from '../../shared/workspace/directory-todo'
import {
  findNewestCodexStateDbPath,
  resolveCodexSqliteHome
} from '../codex/history/index/codex-state-db'
import { admitTranscriptPath } from '../native-chat/transcript-discovery/transcript-path-admission'
import {
  isZstdTranscriptPath,
  zstdTranscriptStream
} from '../native-chat/transcript-streaming/transcript-zstd-decompression'
import SyncDatabase from '../sqlite/sync-database'

type CodexTodo = { tasks: DirectoryTodoTask[]; updatedAt: number }
type RolloutCache = { size: number; mtimeMs: number; byDirectory: Map<string, CodexTodo> }
const rolloutCache = new Map<string, RolloutCache>()

export async function readCodexDirectoryTodo(
  home: string,
  directory: string,
  env: NodeJS.ProcessEnv
): Promise<CodexTodo | null> {
  const dbPath = findNewestCodexStateDbPath(resolveCodexSqliteHome(home, env))
  if (!dbPath) {
    return null
  }
  const key = normalizeRuntimePathForComparison(directory)
  let latest: CodexTodo | null = null
  for (const rolloutPath of directoryRollouts(dbPath, key)) {
    const admitted = await admitTranscriptPath(join(home, 'sessions'), rolloutPath)
    if (!admitted?.relativePath || !/\.jsonl(?:\.zst)?$/i.test(admitted.path)) {
      continue
    }
    const plan = await readRolloutPlan(admitted.path, key)
    if (plan && (!latest || plan.updatedAt > latest.updatedAt)) {
      latest = plan
    }
  }
  return latest
}

function directoryRollouts(dbPath: string, directoryKey: string): string[] {
  const db = new SyncDatabase(dbPath, { readonly: true, fileMustExist: true })
  try {
    if (
      !db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'threads'").get()
    ) {
      return []
    }
    db.function('todo_directory_key', (value) =>
      typeof value === 'string' ? normalizeRuntimePathForComparison(value) : null
    )
    const query = process.platform === 'win32' ? 'todo_directory_key(cwd)' : 'cwd'
    return db
      .prepare(`SELECT DISTINCT rollout_path FROM threads WHERE archived = 0 AND ${query} = ?`)
      .all(directoryKey)
      .flatMap(({ rollout_path }) => (typeof rollout_path === 'string' ? [rollout_path] : []))
  } finally {
    db.close()
  }
}

async function readRolloutPlan(path: string, directory: string): Promise<CodexTodo | null> {
  const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      return null
    }
    throw error
  })
  if (!info?.isFile()) {
    return null
  }
  const cached = rolloutCache.get(path)
  if (cached?.size === info.size && cached.mtimeMs === info.mtimeMs) {
    return cached.byDirectory.get(directory) ?? null
  }
  const byDirectory = await readRolloutPlans(path, directory)
  if (rolloutCache.size >= 64) {
    const oldest = rolloutCache.keys().next()
    if (!oldest.done) {
      rolloutCache.delete(oldest.value)
    }
  }
  rolloutCache.set(path, { size: info.size, mtimeMs: info.mtimeMs, byDirectory })
  return byDirectory.get(directory) ?? null
}

async function readRolloutPlans(
  path: string,
  fallbackDirectory: string
): Promise<Map<string, CodexTodo>> {
  const raw = createReadStream(path)
  const input = isZstdTranscriptPath(path) ? zstdTranscriptStream(raw) : raw
  const lines = createInterface({ input, crlfDelay: Infinity })
  const results = new Map<string, CodexTodo>()
  let directory = fallbackDirectory
  try {
    for await (const line of lines) {
      if (!/"(?:update_plan|plan_update|session_meta|turn_context)"/.test(line)) {
        continue
      }
      let record: { type?: string; timestamp?: string; payload?: Record<string, unknown> }
      try {
        record = JSON.parse(line)
      } catch {
        // A live rollout can end in a partial record.
        continue
      }
      const payload = record?.payload
      if (
        (record?.type === 'session_meta' || record?.type === 'turn_context') &&
        typeof payload?.cwd === 'string'
      ) {
        directory = normalizeRuntimePathForComparison(payload.cwd)
        continue
      }
      const args =
        record?.type === 'response_item' &&
        payload?.type === 'function_call' &&
        payload.name === 'update_plan'
          ? payload.arguments
          : record?.type === 'event_msg' && payload?.type === 'plan_update'
            ? payload
            : null
      const updatedAt = Date.parse(record?.timestamp ?? '')
      const plan = args === null ? null : normalizeNativeChatTaskList('update_plan', args)
      if (plan && Number.isFinite(updatedAt)) {
        results.set(directory, {
          updatedAt,
          tasks: plan.tasks.map((task, index) => ({
            number: String(index + 1),
            content: task.content,
            status: task.status
          }))
        })
      }
    }
  } finally {
    lines.close()
    input.destroy()
  }
  return results
}
