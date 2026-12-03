import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const addFlags = ['depth', 'before', 'after', 'under']

const commands = [
  { action: 'list', args: [], summary: 'List tasks for the current directory' },
  { action: 'add', args: ['text'], summary: 'Add a pending task to the current directory' },
  { action: 'rename', args: ['id', 'text'], summary: 'Rename a task in the current directory' },
  {
    action: 'status',
    args: ['id', 'status'],
    summary: 'Set a status in the current directory (pending, in_progress, completed, cancelled)'
  },
  { action: 'remove', args: ['id'], summary: 'Remove a task from the current directory' },
  {
    action: 'import',
    args: [],
    summary: 'Import existing agent tasks into an empty directory list'
  }
]

export const DIRECTORY_TODO_COMMAND_SPECS: CommandSpec[] = commands.map(
  ({ action, args, summary }) => ({
    path: ['todo', action],
    summary,
    usage: [
      'orca todo',
      action,
      ...args.map((name) => `<${name}>`),
      ...(action === 'add' ? ['[--depth <n> | --before <id> | --after <id> | --under <id>]'] : []),
      '[--json]'
    ].join(' '),
    allowedFlags: [...CLI_GLOBAL_FLAGS, ...args, ...(action === 'add' ? addFlags : [])],
    positionalArgs: args,
    destructive: action === 'remove'
  })
)
