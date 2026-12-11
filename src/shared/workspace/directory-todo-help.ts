import type { HelpTopic } from '../help-plugin/help-topics'

const ordering =
  'Statuses are pending, in_progress, completed and cancelled. Earlier pending or active tasks block progression. Close children before their parent. A refusal reports the blocking tasks and leaves the operation unchanged.'
const identifiers =
  'List first. Use stable IDs to target tasks. Display numbers change automatically with order and hierarchy. The CLI accepts --number for add, rename, status and remove.'

export const directoryTodoHelpTopics: readonly HelpTopic[] = [
  {
    name: 'list',
    summary: 'Read the current folder Todo.',
    details: [
      identifiers,
      'Returns tasks in display order with id, number, content and status. An empty folder returns tasks: [].'
    ],
    examples: [{ tool: 'orc_todo.list', arguments: {} }, 'orc todo list --json']
  },
  {
    name: 'add',
    summary: 'Insert a pending task.',
    details: [
      identifiers,
      'Provide content. Append a root by default. Use depth to append a subtask, or placement {id,relative} where relative is before, after or under. Choose depth or placement. Under inserts the last child. A subtask needs a parent. Insertion before started or closed tasks, or under a closed parent, can be refused.'
    ],
    examples: [
      { action: 'add', content: 'Review changes', placement: { id: 12, relative: 'under' } },
      'orc todo add "Review changes" --under 3 --number'
    ]
  },
  {
    name: 'rename',
    summary: 'Change a task title.',
    details: [
      identifiers,
      'Provide id and content. Task content must have 1–4000 characters after trimming.'
    ],
    examples: [
      { action: 'rename', id: 12, content: 'Review changes' },
      'orc todo rename 3 "Review changes" --number'
    ]
  },
  {
    name: 'status',
    summary: 'Change a task status.',
    details: [identifiers, ordering],
    examples: [
      { action: 'status', id: 12, status: 'in_progress' },
      'orc todo status 3 in_progress --number'
    ]
  },
  {
    name: 'remove',
    summary: 'Delete a task.',
    details: [
      identifiers,
      'Deletes the addressed task and recalculates numbers. Existing children remain and their numbering is normalized.'
    ],
    examples: [{ action: 'remove', id: 12 }, 'orc todo remove 3 --number']
  },
  {
    name: 'import',
    summary: 'Import agent tasks into an empty folder Todo.',
    details: [
      'Copies available OpenCode, Codex or legacy Orca tasks. Requires an empty directory list.'
    ],
    examples: [{ action: 'import' }, 'orc todo import --json']
  },
  {
    name: 'update-tree',
    summary: 'Replace the whole Todo tree atomically.',
    details: [
      'List first and copy the exact returned tasks array into expectedTasks. Supply the entire desired tasks array in preorder. Each entry has content, status and depth (0 for roots). Depth may increase by only one level. Keep id for existing tasks. Omit id for new tasks. Omitted existing tasks are deleted. An empty tasks array clears the list.',
      'The final tree is validated and committed in one transaction. Intermediate states are irrelevant. A stale snapshot, unknown or duplicate ID, missing parent or inconsistent status rejects the entire update with a reason. On a conflict, list again and reconcile before retrying. Read the result for IDs assigned to new tasks.',
      ordering,
      'For MCP, call orc_todo.mutate with the operation object. For the CLI, save {expectedTasks,tasks} in a JSON file and run orc todo update-tree <file> --json.'
    ],
    examples: [
      {
        action: 'update-tree',
        expectedTasks: [],
        tasks: [
          { content: 'Release', status: 'in_progress', depth: 0 },
          { content: 'Review changes', status: 'pending', depth: 1 }
        ]
      },
      'orc todo update-tree tree.json --json'
    ]
  },
  {
    name: 'advance',
    summary: 'Complete an active task and activate its next sibling through the CLI.',
    details: [
      'CLI only. Accepts the current display number. Completes that task and activates its next unfinished sibling at the same level. On the last sibling, reports that there is no next sibling. Advance a parent separately after closing children. If activation fails after completion, the error reports the partial result. Resolve the blocker before retrying.',
      ordering
    ],
    examples: ['orc todo advance 3.1 --json']
  }
]
