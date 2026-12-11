import { mkdir, readFile, realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  directoryTodoMutation,
  type DirectoryTodoMutation,
  type SavedDirectoryTodoTask
} from '../../shared/workspace/directory-todo'
import { createDirectoryTodoStore } from '../../main/directory-todo/directory-todo-store'
import { DirectoryTodoBlockedError } from '../../main/directory-todo/directory-todo-order'
import {
  getOptionalNumberFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printHelp } from '../discovery/help'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'
import { DIRECTORY_TODO_COMMAND_SPECS, DIRECTORY_TODO_HELP } from '../specs/directory-todo'
import { advanceTodo, findTodoByNumber, type ListTodoTasks } from './directory-todo-workflow'
import { readHelpTopic } from '../../shared/help-plugin/help-topics'
import { directoryTodoHelpTopics } from '../../shared/workspace/directory-todo-help'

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

async function openTodo(ctx: HandlerContext) {
  if (ctx.client.isRemote) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Todo commands use the directory on this machine.'
    )
  }
  const cwd = await realpath(ctx.cwd)
  const profile = ctx.client.userDataPath
  const store = createDirectoryTodoStore(profile)
  return {
    list: () => store.list(cwd),
    async mutate(input: unknown) {
      const operation = directoryTodoMutation.safeParse(input)
      if (!operation.success) {
        throw new RuntimeClientError(
          'invalid_argument',
          'Provide a valid task ID, status, task text, or depth.'
        )
      }
      await mkdir(profile, { recursive: true })
      try {
        return await store.mutate(cwd, operation.data)
      } catch (error) {
        if (error instanceof DirectoryTodoBlockedError) {
          throw new RuntimeClientError('todo_blocked', error.message)
        }
        throw error
      }
    }
  }
}

async function run(ctx: HandlerContext, input?: (list: ListTodoTasks) => unknown): Promise<void> {
  const todo = await openTodo(ctx)
  print(input ? await todo.mutate(input(todo.list)) : todo.list(), ctx.json)
}

function taskId(ctx: HandlerContext, list: ListTodoTasks): number {
  const target = getRequiredStringFlag(ctx.flags, 'id')
  return ctx.flags.get('number') === true ? findTodoByNumber(list(), target).id : Number(target)
}

function addMutation(
  ctx: HandlerContext,
  list: ListTodoTasks
): Extract<DirectoryTodoMutation, { action: 'add' }> {
  const depth = getOptionalNumberFlag(ctx.flags, 'depth')
  const byNumber = ctx.flags.get('number') === true
  const anchors = (['before', 'after', 'under'] as const).flatMap((relative) => {
    const target = byNumber
      ? getOptionalStringFlag(ctx.flags, relative)
      : getOptionalNumberFlag(ctx.flags, relative)
    return target === undefined ? [] : [{ relative, target }]
  })
  if (anchors.length > 1 || (anchors.length === 1 && depth !== undefined)) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Choose one of --before, --after, --under, or --depth.'
    )
  }
  const anchor = anchors[0]
  return {
    action: 'add',
    content: getRequiredStringFlag(ctx.flags, 'text'),
    depth,
    placement: anchor && {
      relative: anchor.relative,
      id:
        typeof anchor.target === 'number'
          ? anchor.target
          : findTodoByNumber(list(), anchor.target).id
    }
  }
}

export const DIRECTORY_TODO_HANDLERS: Record<string, CommandHandler> = {
  'todo help': async (ctx) => {
    const topic = getOptionalStringFlag(ctx.flags, 'topic')
    if (topic !== undefined) {
      const help = readHelpTopic(directoryTodoHelpTopics, topic)
      if ('error' in help) {
        throw new RuntimeClientError(
          'invalid_argument',
          `${help.error}. Topics: ${help.topics.join(', ')}`
        )
      }
      console.log(
        ctx.json || !('name' in help)
          ? JSON.stringify(help, null, 2)
          : [
              help.name,
              help.summary,
              ...help.details,
              ...help.examples.map((example) =>
                typeof example === 'string' ? example : JSON.stringify(example, null, 2)
              )
            ].join('\n\n')
      )
      return
    }
    if (ctx.json) {
      console.log(
        JSON.stringify({ ...DIRECTORY_TODO_HELP, commands: DIRECTORY_TODO_COMMAND_SPECS }, null, 2)
      )
    } else {
      printHelp(DIRECTORY_TODO_COMMAND_SPECS, ['todo', 'help'])
    }
  },
  'todo list': (ctx) => run(ctx),
  'todo add': (ctx) => run(ctx, (list) => addMutation(ctx, list)),
  'todo rename': (ctx) =>
    run(ctx, (list) => ({
      action: 'rename',
      id: taskId(ctx, list),
      content: getRequiredStringFlag(ctx.flags, 'text')
    })),
  'todo status': (ctx) =>
    run(ctx, (list) => ({
      action: 'status',
      id: taskId(ctx, list),
      status: getRequiredStringFlag(ctx.flags, 'status')
    })),
  'todo remove': (ctx) => run(ctx, (list) => ({ action: 'remove', id: taskId(ctx, list) })),
  'todo import': (ctx) => run(ctx, () => ({ action: 'import' })),
  'todo update-tree': async (ctx) => {
    const file = resolve(ctx.cwd, getRequiredStringFlag(ctx.flags, 'file'))
    const input = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
    const todo = await openTodo(ctx)
    print(await todo.mutate({ ...input, action: 'update-tree' }), ctx.json)
  },
  'todo advance': async (ctx) => {
    const number = getRequiredStringFlag(ctx.flags, 'task-number')
    const result = await advanceTodo(number, await openTodo(ctx))
    if (ctx.json) {
      console.log(JSON.stringify(result, null, 2))
      return
    }
    console.log(`Completed ${result.completed.number} ${result.completed.content}.`)
    console.log(
      result.active
        ? `In progress: ${result.active.number} ${result.active.content}.`
        : 'No pending task at this level.'
    )
  }
}
