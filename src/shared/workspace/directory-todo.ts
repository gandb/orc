import { z } from 'zod'

export const directoryTodoStatus = z.enum(['pending', 'in_progress', 'completed', 'cancelled'])
export type DirectoryTodoStatus = z.infer<typeof directoryTodoStatus>

export type DirectoryTodoTask = {
  number: string
  content: string
  status: DirectoryTodoStatus
}

export type SavedDirectoryTodoTask = DirectoryTodoTask & { id: number }

export const DIRECTORY_TODO_BLOCKED_PREFIX = 'Todo blocked. '

const id = z.number().int().positive()
const content = z.string().trim().min(1).max(4000)
const placement = z.object({ relative: z.enum(['before', 'after', 'under']), id })
const snapshotTask = z.object({ id, number: z.string(), content, status: directoryTodoStatus })
export const directoryTodoMutation = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    content,
    depth: z.number().int().nonnegative().optional(),
    placement: placement.optional()
  }),
  z.object({ action: z.literal('rename'), id, content }),
  z.object({ action: z.literal('status'), id, status: directoryTodoStatus }),
  z.object({ action: z.literal('remove'), id }),
  z.object({ action: z.literal('import') }),
  z.object({
    action: z.literal('update-tree'),
    expectedTasks: z.array(snapshotTask),
    tasks: z.array(
      z.object({
        id: id.optional(),
        content,
        status: directoryTodoStatus,
        depth: z.number().int().nonnegative()
      })
    )
  })
])
export type DirectoryTodoMutation = z.infer<typeof directoryTodoMutation>

export function numberDirectoryTasks<T extends { depth: number }>(
  tasks: readonly T[]
): (Omit<T, 'depth'> & { number: string })[] {
  const counters: number[] = []
  return tasks.map(({ depth: requestedDepth, ...task }) => {
    const depth = Math.min(requestedDepth, counters.length)
    counters.length = depth + 1
    counters[depth] = (counters[depth] ?? 0) + 1
    return { ...task, number: counters.join('.') }
  })
}
