import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const addFlags = ['depth', 'before', 'after', 'under']
const numberAwareActions = new Set(['add', 'rename', 'status', 'remove'])

export const DIRECTORY_TODO_HELP = {
  notes: [
    'Run commands from the local directory whose tasks you want to manage. The CLI and sidebar share that directory’s list.',
    'Display numbers such as 3.2 follow the current order and hierarchy. Read the list before choosing a number. The stable IDs shown beside each task stay the same when the list is renumbered.',
    'Add at the end by default. Use --before or --after to insert a sibling, --under to add the last child of a task, or --depth to append an indented item. Inserting a task shifts later numbers and preserves existing items.',
    'Add, rename, status, and remove use stable IDs by default. Pass --number to use the current display number as the target or insertion anchor.',
    'Set status to pending, in_progress, completed, or cancelled. Earlier pending or active tasks block progression. Close a task’s children before closing their parent. A refusal reports the blocking tasks.',
    'Advance takes the display number of the active task. It completes that task and activates the next unfinished sibling at the same level. On the last sibling it completes the task and reports that there is no next sibling. Advance a parent separately once its children are closed.',
    'If advance completes the current task but cannot activate the next one, it reports what was completed and why activation failed. Rerun advance with the same task number after resolving the blocker.',
    'Remove deletes the addressed task and recalculates display numbers. Import copies available OpenCode, Codex, or legacy Orca tasks into an empty list.',
    'Pass --json for structured output. An unsuccessful command exits with a nonzero status and reports the reason.'
  ],
  examples: [
    'orca todo list --json',
    'orca todo add "Review changes"',
    'orca todo add "Check dependencies" --before 3 --number',
    'orca todo add "Check tests" --under 3 --number',
    'orca todo rename 3.1 "Run focused tests" --number',
    'orca todo status 3.1 in_progress --number',
    'orca todo advance 3.1 --json',
    'orca todo remove 3.2 --number',
    'orca todo import --json'
  ]
}

const commands = [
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
      '[--json]'
    ].join(' '),
    allowedFlags: [
      ...CLI_GLOBAL_FLAGS,
      ...args,
      ...(action === 'add' ? addFlags : []),
      ...(numberAwareActions.has(action) ? ['number'] : [])
    ],
    ...(numberAwareActions.has(action) ? { booleanFlags: ['number'] } : {}),
    ...(action === 'help' ? DIRECTORY_TODO_HELP : {}),
    positionalArgs: args,
    destructive: action === 'remove'
  })
)
