import { useState, type ReactNode } from 'react'
import { Ellipsis, Moon, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  AGENT_SESSION_CONVERSATION_NAME_MAX_LENGTH,
  normalizeAgentSessionConversationName
} from '../../../../../shared/agent-session/conversation-naming/agent-session-conversation-name'
import type {
  WorkspaceStatus,
  WorkspaceStatusDefinition
} from '../../../../../shared/worktree/types'
import { moveDirectoryConversation } from './directory-conversation-workflow'

export function DirectoryConversationActions({
  sessionId,
  label,
  status,
  columns,
  children,
  pinned,
  sleeping,
  onRename,
  onSleep,
  onTogglePin,
  onRemove
}: {
  sessionId: string
  label: string
  status: WorkspaceStatus
  columns: readonly WorkspaceStatusDefinition[]
  children: ReactNode
  pinned: boolean
  sleeping: boolean
  onRename: (name: string) => Promise<boolean>
  onSleep: () => void
  onTogglePin: () => void
  onRemove: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(label)
  const [saving, setSaving] = useState(false)
  const validName = normalizeAgentSessionConversationName(draft)

  async function rename(): Promise<void> {
    if (validName === null || saving) {
      return
    }
    setSaving(true)
    try {
      if (await onRename(validName)) {
        setRenaming(false)
      }
    } catch {
      toast.error(t('components.tab.bar.chatRename.failed', "Couldn't rename this chat"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
        <div
          className="flex min-w-0 flex-1 items-center gap-1"
          onContextMenu={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setMenuOpen(true)
          }}
        >
          {children}
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="shrink-0"
              aria-label={t(
                'auto.components.sidebar.directoryConversation.actions',
                'Folder conversation actions'
              )}
            >
              <Ellipsis className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </div>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onSleep} disabled={sleeping}>
            <Moon className="size-3.5" />
            {t('auto.components.sidebar.directoryConversation.sleep', 'Sleep')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onTogglePin}>
            {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
            {pinned
              ? t('auto.components.sidebar.directoryConversation.unpin', 'Unpin')
              : t('auto.components.sidebar.directoryConversation.pin', 'Pin')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDraft(label)
              setRenaming(true)
            }}
          >
            <Pencil className="size-3.5" />
            {t('auto.components.sidebar.directoryConversation.rename', 'Rename')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>
            {t('auto.components.sidebar.directoryConversation.moveTo', 'Move to')}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={status}
            onValueChange={(nextStatus) => {
              try {
                moveDirectoryConversation(sessionId, nextStatus)
              } catch {
                toast.error(
                  t(
                    'auto.components.sidebar.directoryConversation.moveFailed',
                    "Couldn't move this conversation."
                  )
                )
              }
            }}
          >
            {columns.map(({ id, label: phase }) => (
              <DropdownMenuRadioItem key={id} value={id}>
                {phase}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
            <Trash2 className="size-3.5" />
            {t('auto.components.sidebar.directoryConversation.remove', 'Remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={removing} onOpenChange={setRemoving}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(
                'auto.components.sidebar.directoryConversation.removeTitle',
                'Remove folder from Orca?'
              )}
            </DialogTitle>
            <DialogDescription>
              {t(
                'auto.components.sidebar.directoryConversation.removeDescription',
                'This closes the folder’s terminals. Your files and Codex history stay on disk.'
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(false)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button variant="destructive" onClick={onRemove}>
              {t('auto.components.sidebar.directoryConversation.remove', 'Remove')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={renaming}
        onOpenChange={(open) => {
          if (!saving) {
            setRenaming(open)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(
                'auto.components.sidebar.directoryConversation.renameTitle',
                'Rename conversation'
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t(
                'auto.components.sidebar.directoryConversation.renameDescription',
                'Give this folder conversation a name.'
              )}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void rename()
            }}
          >
            <Input
              aria-label={t(
                'auto.components.sidebar.directoryConversation.name',
                'Conversation name'
              )}
              value={draft}
              maxLength={AGENT_SESSION_CONVERSATION_NAME_MAX_LENGTH}
              onChange={(event) => setDraft(event.target.value)}
              onFocus={(event) => event.target.select()}
              disabled={saving}
            />
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenaming(false)}
                disabled={saving}
              >
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button type="submit" disabled={saving || validName === null}>
                {t('common.save', 'Save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
