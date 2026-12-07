import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'

const getTypedEntry = createLocalizedCatalog((): SettingsSearchEntry => ({
  targetSectionId: 'chat-permissions',
  title: translate('settings.chat.permissionsTitle', 'Permissions for new chats'),
  description: translate(
    'settings.chat.providerPermissions',
    'New chats use the permissions shown below.'
  )
}))

const getLegacyEntry = createLocalizedCatalog((): SettingsSearchEntry => ({
  targetSectionId: 'chat-permissions',
  title: translate('settings.chat.permissionsTitle', 'Permissions for new chats'),
  description: translate(
    'settings.chat.newChatPermissions',
    'Applies to new chats.'
  )
}))

export function getChatPermissionSearchEntry(typedPermissions = false): SettingsSearchEntry {
  return typedPermissions ? getTypedEntry() : getLegacyEntry()
}
