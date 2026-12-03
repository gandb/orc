import { useEffect, useRef, useState } from 'react'
import { Check, Circle, Minus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  DIRECTORY_TODO_BLOCKED_PREFIX,
  type DirectoryTodoStatus,
  type SavedDirectoryTodoTask
} from '../../../../../shared/workspace/directory-todo'

const statuses = {
  pending: { icon: Circle, key: 'directoryTodo.status.pending', label: 'Pending' },
  in_progress: { icon: null, key: 'directoryTodo.status.inProgress', label: 'In progress' },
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
  const [busy, setBusy] = useState(false)
  const writeVersion = useRef(0)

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

  async function updateStatus(id: number, status: DirectoryTodoStatus): Promise<void> {
    if (busy) {
      return
    }
    setBusy(true)
    setWriteError(null)
    writeVersion.current += 1
    try {
      const updated = await window.api.app.directoryTodo(directory, {
        action: 'status',
        id,
        status
      })
      setTasks(updated)
      setLoadFailed(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const prefix = message.indexOf(DIRECTORY_TODO_BLOCKED_PREFIX)
      setWriteError(
        prefix === -1
          ? t('directoryTodo.writeFailed', 'Could not save this change. Try again.')
          : message.slice(prefix + DIRECTORY_TODO_BLOCKED_PREFIX.length)
      )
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
        </div>
      )}
      <ol className="min-h-0 overflow-y-auto px-2 py-2">
        {visible?.map((task) => (
          <DirectoryTodoRow
            key={task.id}
            task={task}
            busy={busy}
            onStatus={(status) => void updateStatus(task.id, status)}
          />
        ))}
      </ol>
    </section>
  )
}

function DirectoryTodoRow({
  task,
  busy,
  onStatus
}: {
  task: SavedDirectoryTodoTask
  busy: boolean
  onStatus: (status: DirectoryTodoStatus) => void
}): React.JSX.Element {
  const t = useTranslate()
  const status = statuses[task.status]
  const Icon = status.icon
  const label = t(status.key, status.label)
  const active = task.status === 'in_progress'
  const cancelled = task.status === 'cancelled'
  return (
    <li className={cn(task.number.includes('.') && 'ml-3')} data-current={active || undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              'h-auto min-h-8 w-full items-start justify-start gap-1 rounded-sm p-0 text-left text-xs font-normal whitespace-normal focus-visible:ring-inset',
              active &&
                'bg-workspace-status-progress/20 text-foreground inset-ring inset-ring-workspace-status-progress/65 font-semibold shadow-xs shadow-workspace-status-progress/40 hover:bg-workspace-status-progress/25 hover:text-foreground dark:hover:bg-workspace-status-progress/25',
              cancelled && 'text-muted-foreground'
            )}
            disabled={busy}
            aria-label={`${label} · ${task.content}`}
            title={label}
          >
            <span className="flex size-8 shrink-0 items-center justify-center" aria-hidden="true">
              {Icon && <Icon className="size-3.5" />}
            </span>
            <span className="shrink-0 py-2 tabular-nums text-muted-foreground">{task.number}</span>
            <span className={cn('min-w-0 break-words py-2 pr-2', cancelled && 'line-through')}>
              {task.content}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {(Object.keys(statuses) as DirectoryTodoStatus[]).map((value) => (
            <DropdownMenuItem
              key={value}
              disabled={value === task.status}
              onSelect={() => onStatus(value)}
            >
              {t(statuses[value].key, statuses[value].label)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
