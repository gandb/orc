import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import SyncDatabase from '../sqlite/sync-database'
import { readDirectoryTodo } from './directory-todo'

test('shows only tasks for the exact directory and ranks changes by task writes', async () => {
  const home = await mkdtemp(join(tmpdir(), 'orc-directory-todo-'))
  try {
    const data = join(home, 'data')
    const codex = join(home, 'codex')
    const first = join(home, 'first')
    const second = join(home, 'second')
    const nested = join(first, 'nested')
    const env = { XDG_DATA_HOME: data, CODEX_HOME: codex }
    const todoFiles = join(data, 'opencode-todo')
    const legacy = join(data, 'taulukko', 'orca', 'todo')
    const sessions = join(codex, 'sessions')
    await Promise.all(
      [todoFiles, legacy, sessions, join(data, 'opencode')].map((dir) =>
        mkdir(dir, { recursive: true })
      )
    )

    const openCode = new SyncDatabase(join(data, 'opencode', 'opencode.db'))
    try {
      openCode.exec('CREATE TABLE session_v2 (id TEXT, directory TEXT, time_viewed INTEGER)')
      const insert = openCode.prepare('INSERT INTO session_v2 VALUES (?, ?, ?)')
      insert.run('ses_first', first, 1)
      insert.run('ses_viewed', first, 2)
    } finally {
      openCode.close()
    }
    const openCodeTodo = join(todoFiles, 'ses_first.json')
    await writeFile(
      openCodeTodo,
      JSON.stringify({
        items: [
          { content: 'OpenCode parent', status: 'in_progress', depth: 0 },
          { content: 'OpenCode child', status: 'cancelled', depth: 1 }
        ]
      })
    )
    await utimes(openCodeTodo, 100, 100)

    const codexDb = new SyncDatabase(join(codex, 'state_5.sqlite'))
    try {
      codexDb.exec('CREATE TABLE threads (rollout_path TEXT, cwd TEXT, archived INTEGER)')
      const insert = codexDb.prepare('INSERT INTO threads VALUES (?, ?, 0)')
      for (const [directory, name] of [
        [first, 'first'],
        [nested, 'nested']
      ] as const) {
        const rollout = join(sessions, `${name}.jsonl`)
        insert.run(rollout, directory)
        const args = { plan: [{ step: `Codex ${name}`, status: 'completed' }] }
        await writeFile(
          rollout,
          `${JSON.stringify({
            timestamp: '1970-01-01T00:00:50Z',
            type: 'response_item',
            payload: { type: 'function_call', name: 'update_plan', arguments: JSON.stringify(args) }
          })}\n`
        )
      }
    } finally {
      codexDb.close()
    }
    const key = createHash('sha1')
      .update(process.platform === 'win32' ? second.toLowerCase() : second)
      .digest('hex')
      .slice(0, 12)
    await writeFile(
      join(legacy, `${key}.json`),
      JSON.stringify({
        items: [{ content: 'Legacy second', status: 'pending', depth: 0 }]
      })
    )

    expect(await readDirectoryTodo(first, env, home)).toEqual([
      { number: '1', content: 'OpenCode parent', status: 'in_progress' },
      { number: '1.1', content: 'OpenCode child', status: 'cancelled' }
    ])
    expect(await readDirectoryTodo(nested, env, home)).toEqual([
      { number: '1', content: 'Codex nested', status: 'completed' }
    ])
    expect(await readDirectoryTodo(second, env, home)).toEqual([
      { number: '1', content: 'Legacy second', status: 'pending' }
    ])
    expect(await readDirectoryTodo(join(home, 'unknown'), env, home)).toEqual([])
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})
