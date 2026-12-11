import { directoryTodoHelpTopics } from '../../shared/workspace/directory-todo-help'
import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const addFlags = ['depth', 'before', 'after', 'under']
const numberAwareActions = new Set(['add', 'rename', 'status', 'remove'])

export const DIRECTORY_TODO_HELP = {
  notes: [
    'Use orc_help.help to read API documentation on demand. Run orc todo help --topic <name> for one topic. MCP mutation examples below are operation objects passed to orc_todo.mutate.',
    ...directoryTodoHelpTopics.flatMap((topic) => [topic.summary, ...topic.details])
  ],
  examples: directoryTodoHelpTopics.flatMap((topic) =>
    topic.examples.filter((example): example is string => typeof example === 'string')
  )
}
const commands = [
  {
    action: 'update-tree',
    args: ['file'],
    summary: 'Atomically replace the directory Todo tree from a JSON snapshot'
  },
  { action: 'help', args: [], summary: 'Read the complete directory Todo guide and examples' },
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
    action: 'advance',
    args: ['task-number'],
    summary: 'Complete an active task and activate the next sibling by display number'
  },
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
      ...(numberAwareActions.has(action) ? ['[--number]'] : []),
      ...(action === 'help' ? ['[--topic <name>]'] : []),
      '[--json]'
    ].join(' '),
    allowedFlags: [
      ...CLI_GLOBAL_FLAGS,
      ...args,
      ...(action === 'help' ? ['topic'] : []),
      ...(action === 'add' ? addFlags : []),
      ...(numberAwareActions.has(action) ? ['number'] : [])
    ],
    ...(numberAwareActions.has(action) ? { booleanFlags: ['number'] } : {}),
    ...(action === 'help' ? DIRECTORY_TODO_HELP : {}),
    positionalArgs: args,
    destructive: action === 'remove' || action === 'update-tree'
  })
)
