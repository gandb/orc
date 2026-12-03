import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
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
