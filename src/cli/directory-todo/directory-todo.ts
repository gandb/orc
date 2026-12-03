import { mkdir, realpath } from 'node:fs/promises'
import {
  directoryTodoMutation,
  type DirectoryTodoMutation,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { createDirectoryTodoStore } from '../../main/directory-todo/directory-todo-store'
import { DirectoryTodoBlockedError } from '../../main/directory-todo/directory-todo-order'
import { getOptionalNumberFlag, getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'

const marks = { pending: ' ', in_progress: '~', completed: 'x', cancelled: '-' } as const

function print(tasks: SavedDirectoryTodoTask[], json: boolean): void {
  if (json) {
    console.log(JSON.stringify({ tasks }, null, 2))
    return
  }
  console.log(
    tasks.length === 0
      ? 'No tasks for this directory.'
      : tasks
          .map((task) => `${task.number} [${marks[task.status]}] ${task.content} (id ${task.id})`)
          .join('\n')
  )
}

async function run(ctx: HandlerContext, input?: unknown): Promise<void> {
  if (ctx.client.isRemote) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Todo commands use the directory on this machine.'
    )
  }
  const cwd = await realpath(ctx.cwd)
  const store = createDirectoryTodoStore(ctx.client.userDataPath)
  if (input === undefined) {
    print(store.list(cwd), ctx.json)
    return
  }
  const operation = directoryTodoMutation.safeParse(input)
  if (!operation.success) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Provide a valid task ID, status, task text, or depth.'
    )
  }
  await mkdir(ctx.client.userDataPath, { recursive: true })
  try {
    print(await store.mutate(cwd, operation.data), ctx.json)
  } catch (error) {
    if (error instanceof DirectoryTodoBlockedError) {
      throw new RuntimeClientError('todo_blocked', error.message)
    }
    throw error
  }
}

function taskId(ctx: HandlerContext): number {
  return Number(getRequiredStringFlag(ctx.flags, 'id'))
}

function addMutation(ctx: HandlerContext): Extract<DirectoryTodoMutation, { action: 'add' }> {
  const depth = getOptionalNumberFlag(ctx.flags, 'depth')
  const anchors = (['before', 'after', 'under'] as const)
    .map((relative) => ({ relative, id: getOptionalNumberFlag(ctx.flags, relative) }))
    .filter(
      (anchor): anchor is { relative: typeof anchor.relative; id: number } =>
        anchor.id !== undefined
    )
  if (anchors.length > 1 || (anchors.length === 1 && depth !== undefined)) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Choose one of --before, --after, --under, or --depth.'
    )
  }
  return {
    action: 'add',
    content: getRequiredStringFlag(ctx.flags, 'text'),
    depth,
    placement: anchors[0]
  }
}

export const DIRECTORY_TODO_HANDLERS: Record<string, CommandHandler> = {
  'todo list': (ctx) => run(ctx),
  'todo add': (ctx) => run(ctx, addMutation(ctx)),
  'todo rename': (ctx) =>
    run(ctx, {
      action: 'rename',
      id: taskId(ctx),
      content: getRequiredStringFlag(ctx.flags, 'text')
    }),
  'todo status': (ctx) =>
    run(ctx, {
      action: 'status',
      id: taskId(ctx),
      status: getRequiredStringFlag(ctx.flags, 'status')
    }),
  'todo remove': (ctx) => run(ctx, { action: 'remove', id: taskId(ctx) }),
  'todo import': (ctx) => run(ctx, { action: 'import' })
}
