import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import SyncDatabase from '../sqlite/sync-database'
import { createDirectoryTodoStore } from './directory-todo-store'

test('creates and updates independent directory lists that survive reopening the store', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orc-native-todo-'))
  try {
    const directory = join(profile, 'project')
    const other = join(directory, 'nested')
    const first = createDirectoryTodoStore(profile)
    expect(first.list(directory)).toEqual([])
    const [task] = await first.mutate(directory, { action: 'add', content: 'Write tests' })
    expect(task).toMatchObject({ number: '1', content: 'Write tests', status: 'pending' })
    await first.mutate(other, { action: 'add', content: 'Nested task' })
    await first.mutate(directory, { action: 'rename', id: task.id, content: 'Verify feature' })
    await first.mutate(directory, { action: 'status', id: task.id, status: 'completed' })
    expect(await first.mutate(other, { action: 'remove', id: task.id })).toMatchObject([
      { number: '1', content: 'Nested task', status: 'pending' }
    ])
    const reopened = createDirectoryTodoStore(profile)
    expect(reopened.list(directory)).toEqual([
      { id: task.id, number: '1', content: 'Verify feature', status: 'completed' }
    ])
    expect(await reopened.mutate(directory, { action: 'remove', id: task.id })).toEqual([])
    expect(reopened.list(other)).toMatchObject([{ content: 'Nested task' }])
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})

test('reports what blocks a later branch and allows it after the earlier branch is closed', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orc-native-todo-order-'))
  try {
    const directory = join(profile, 'project')
    const store = createDirectoryTodoStore(profile)
    for (const [content, depth] of [
      ['First', 0],
      ['Skipped', 0],
      ['Earlier branch', 0],
      ['Earlier child', 1],
      ['Later branch', 0],
      ['Later child', 1]
    ] as const) {
      await store.mutate(directory, { action: 'add', content, depth })
    }
    const [first, skipped, earlier, earlierChild, later, laterChild] = store.list(directory)
    const status = (id: number, value: (typeof first)['status']) =>
      store.mutate(directory, { action: 'status', id, status: value })
    await status(first.id, 'completed')
    await status(skipped.id, 'cancelled')
    await status(earlier.id, 'in_progress')
    const before = store.list(directory)
    await expect(status(laterChild.id, 'completed')).rejects.toThrow(
      /Cannot complete task 4\.1 .*Task 3 \(id \d+\) is still in progress/s
    )
    await expect(status(earlier.id, 'completed')).rejects.toThrow(/Task 3\.1 .* is still pending/)
    expect(store.list(directory)).toEqual(before)
    await status(earlierChild.id, 'completed')
    await expect(status(earlier.id, 'pending')).rejects.toThrow(/Task 3\.1 .* is already completed/)
    await status(earlier.id, 'completed')
    await status(later.id, 'in_progress')
    await status(laterChild.id, 'completed')
    expect(store.list(directory).at(-1)).toMatchObject({ number: '4.1', status: 'completed' })
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})

test('places agent tasks within an existing list without changing task IDs', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orc-native-todo-placement-'))
  try {
    const directory = join(profile, 'project')
    const db = new SyncDatabase(join(profile, 'directory-todo.sqlite'))
    try {
      db.exec(
        'CREATE TABLE directory_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, directory TEXT NOT NULL, ' +
          'content TEXT NOT NULL, status TEXT NOT NULL, depth INTEGER NOT NULL)'
      )
      const insert = db.prepare(
        'INSERT INTO directory_tasks (id, directory, content, status, depth) VALUES (?, ?, ?, ?, 0)'
      )
      const key = normalizeRuntimePathForComparison(directory)
      insert.run(2, key, 'Existing active', 'in_progress')
      insert.run(9, key, 'Existing later', 'pending')
    } finally {
      db.close()
    }

    const store = createDirectoryTodoStore(profile)
    expect(store.list(directory)).toMatchObject([
      { id: 2, number: '1', status: 'in_progress' },
      { id: 9, number: '2', status: 'pending' }
    ])
    await expect(
      store.mutate(directory, {
        action: 'add',
        content: 'Too early',
        placement: { relative: 'before', id: 2 }
      })
    ).rejects.toThrow(/Task 1 \(id 2\) is still in progress/)
    await store.mutate(directory, {
      action: 'add',
      content: 'Child of active',
      placement: { relative: 'under', id: 2 }
    })
    await store.mutate(directory, {
      action: 'add',
      content: 'After branch',
      placement: { relative: 'after', id: 2 }
    })
    await store.mutate(directory, {
      action: 'add',
      content: 'Before later',
      placement: { relative: 'before', id: 9 }
    })
    await store.mutate(directory, { action: 'add', content: 'Appended' })
    const reopened = createDirectoryTodoStore(profile)
    expect(reopened.list(directory)).toMatchObject([
      { id: 2, number: '1', content: 'Existing active', status: 'in_progress' },
      { number: '1.1', content: 'Child of active' },
      { number: '2', content: 'After branch' },
      { number: '3', content: 'Before later' },
      { id: 9, number: '4', content: 'Existing later', status: 'pending' },
      { number: '5', content: 'Appended' }
    ])
    const child = reopened.list(directory)[1]
    const updated = await reopened.mutate(directory, { action: 'remove', id: child.id })
    expect(updated.map((task) => task.number)).toEqual(['1', '2', '3', '4', '5'])
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})
