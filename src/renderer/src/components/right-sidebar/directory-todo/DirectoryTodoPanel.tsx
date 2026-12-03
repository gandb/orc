import { useEffect, useRef, useState } from 'react'
import { Check, Circle, CircleDot, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  DIRECTORY_TODO_BLOCKED_PREFIX,
  type DirectoryTodoMutation,
  type DirectoryTodoStatus,
  type SavedDirectoryTodoTask
} from '../../../../../shared/workspace/directory-todo'

const statuses = {
  pending: { icon: Circle, key: 'directoryTodo.status.pending', label: 'Pending' },
  in_progress: { icon: CircleDot, key: 'directoryTodo.status.inProgress', label: 'In progress' },
  completed: { icon: Check, key: 'directoryTodo.status.completed', label: 'Completed' },
  cancelled: { icon: Minus, key: 'directoryTodo.status.cancelled', label: 'Cancelled' }
} as const

export default function DirectoryTodoPanel({
  directory
}: {
  directory: string | null
}): React.JSX.Element {
  const t = useTranslate()
  if (directory) {
    return <DirectoryTodoList directory={directory} />
  }
  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label={t('directoryTodo.title', 'Todo')}>
      <header className="shrink-0 border-b border-border px-3 py-2">
        <h2 className="text-sm font-medium">{t('directoryTodo.title', 'Todo')}</h2>
      </header>
      <p className="px-3 py-2 text-xs text-muted-foreground">
        {t('directoryTodo.chooseDirectory', 'Open a local directory to see its Todo list.')}
      </p>
    </section>
  )
}

function DirectoryTodoList({ directory }: { directory: string }): React.JSX.Element {
  const t = useTranslate()
  const [tasks, setTasks] = useState<SavedDirectoryTodoTask[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const writeVersion = useRef(0)
  const draftInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let closed = false
    let timeout: ReturnType<typeof setTimeout> | undefined

    const refresh = async (): Promise<void> => {
      const version = writeVersion.current
      try {
        const updated = await window.api.app.directoryTodo(directory)
        if (!closed && version === writeVersion.current) {
          setTasks(updated)
          setLoadFailed(false)
        }
      } catch {
        if (!closed && version === writeVersion.current) {
          setLoadFailed(true)
        }
      } finally {
        if (!closed) {
          timeout = setTimeout(() => void refresh(), 2000)
        }
      }
    }

    void refresh()
    return () => {
      closed = true
      clearTimeout(timeout)
    }
  }, [directory])

  async function mutate(operation: DirectoryTodoMutation): Promise<boolean> {
    if (busy) {
      return false
    }
    setBusy(true)
    setWriteError(null)
    writeVersion.current += 1
    try {
      const updated = await window.api.app.directoryTodo(directory, operation)
      setTasks(updated)
      setLoadFailed(false)
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const prefix = message.indexOf(DIRECTORY_TODO_BLOCKED_PREFIX)
      setWriteError(
        prefix === -1
          ? t('directoryTodo.writeFailed', 'Could not save this change. Try again.')
          : message.slice(prefix + DIRECTORY_TODO_BLOCKED_PREFIX.length)
      )
      return false
    } finally {
      writeVersion.current += 1
      setBusy(false)
    }
  }

  const term = filter.trim().toLowerCase()
  const visible = tasks?.filter(
    (task) => task.number.startsWith(term) || task.content.toLowerCase().includes(term)
  )
  const done = tasks?.filter(
    (task) => task.status === 'completed' || task.status === 'cancelled'
  ).length
  const filterLabel = t('directoryTodo.filter', 'Filter tasks')
  const draftLabel =
    editing === null ? t('directoryTodo.add', 'Add task') : t('directoryTodo.rename', 'Rename task')
  const saveLabel = t('directoryTodo.save', 'Save task')

  function resetDraft(): void {
    setDraft('')
    setEditing(null)
  }

  async function submitDraft(): Promise<void> {
    const content = draft.trim()
    if (!content) {
      return
    }
    const saved = await mutate(
      editing === null ? { action: 'add', content } : { action: 'rename', id: editing, content }
    )
    if (saved) {
      resetDraft()
      setFilter('')
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label={t('directoryTodo.title', 'Todo')}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h2 className="text-sm font-medium">{t('directoryTodo.title', 'Todo')}</h2>
        {tasks && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {done}/{tasks.length}
          </span>
        )}
      </header>
      <form
        className="flex shrink-0 gap-1 px-3 pt-2"
        onSubmit={(event) => {
          event.preventDefault()
          void submitDraft()
        }}
      >
        <Input
          ref={draftInput}
          className="h-7 min-w-0 text-xs"
          aria-label={draftLabel}
          placeholder={draftLabel}
          maxLength={4000}
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && editing !== null) {
              resetDraft()
            }
          }}
        />
        <Button
          type="submit"
          size="icon-sm"
          variant="ghost"
          aria-label={saveLabel}
          disabled={busy || !draft.trim()}
        >
          {editing === null ? <Plus /> : <Check />}
        </Button>
        {editing !== null && (
          <Button type="button" size="sm" variant="ghost" onClick={resetDraft}>
            {t('directoryTodo.cancelEdit', 'Cancel')}
          </Button>
        )}
      </form>
      {tasks && tasks.length > 0 && (
        <div className="shrink-0 px-3 pt-2">
          <Input
            type="search"
            className="h-7 text-xs"
            aria-label={filterLabel}
            placeholder={filterLabel}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </div>
      )}
      {writeError && (
        <p
          role="alert"
          className="max-h-24 overflow-y-auto break-words px-3 pt-2 text-xs text-destructive"
        >
          {writeError}
        </p>
      )}
      {loadFailed && (
        <p role="alert" className="px-3 pt-2 text-xs text-destructive">
          {t('directoryTodo.unavailable', 'Could not load tasks for this directory. Retrying…')}
        </p>
      )}
      {!loadFailed && !visible?.length && (
        <div className="px-3 py-2 text-xs text-muted-foreground">
          <p role="status">
            {tasks === null
              ? t('directoryTodo.loading', 'Loading tasks…')
              : tasks.length === 0
                ? t('directoryTodo.empty', 'No tasks for this directory')
                : t('directoryTodo.noMatches', 'No matching tasks')}
          </p>
          {tasks?.length === 0 && (
            <Button
              className="mt-1"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void mutate({ action: 'import' })}
            >
              {t('directoryTodo.import', 'Import existing tasks')}
            </Button>
          )}
        </div>
      )}
      <ol className="min-h-0 overflow-y-auto px-2 py-2">
        {visible?.map((task) => (
          <DirectoryTodoRow
            key={task.id}
            task={task}
            busy={busy}
            onRename={() => {
              setEditing(task.id)
              setDraft(task.content)
              requestAnimationFrame(() => draftInput.current?.focus())
            }}
            onMutate={(operation) => {
              void mutate(operation)
            }}
          />
        ))}
      </ol>
    </section>
  )
}

function DirectoryTodoRow({
  task,
  busy,
  onRename,
  onMutate
}: {
  task: SavedDirectoryTodoTask
  busy: boolean
  onRename: () => void
  onMutate: (operation: DirectoryTodoMutation) => void
}): React.JSX.Element {
  const t = useTranslate()
  const status = statuses[task.status]
  const Icon = status.icon
  const label = t(status.key, status.label)
  return (
    <li
      className={cn(
        'flex min-h-7 items-start gap-1 rounded-sm text-xs',
        task.number.includes('.') && 'ml-3',
        task.status === 'in_progress' && 'bg-accent font-medium',
        task.status === 'cancelled' && 'text-muted-foreground'
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={busy}
            aria-label={`${label} · ${task.content}`}
            title={label}
          >
            <Icon className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {(Object.keys(statuses) as DirectoryTodoStatus[]).map((value) => (
            <DropdownMenuItem
              key={value}
              disabled={value === task.status}
              onSelect={() => onMutate({ action: 'status', id: task.id, status: value })}
            >
              {t(statuses[value].key, statuses[value].label)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onRename}>
            {t('directoryTodo.rename', 'Rename task')}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => onMutate({ action: 'remove', id: task.id })}
          >
            {t('directoryTodo.remove', 'Remove task')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="shrink-0 py-1.5 tabular-nums text-muted-foreground">{task.number}</span>
      <span
        className={cn('min-w-0 break-words py-1.5', task.status === 'cancelled' && 'line-through')}
      >
        {task.content}
      </span>
    </li>
  )
}
