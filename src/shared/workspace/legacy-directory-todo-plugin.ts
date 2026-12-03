import { pluginPanelTabKey } from '../plugins/frames/plugin-tab-key'

const pluginKey = 'local.orca-todo'
export const LEGACY_DIRECTORY_TODO_TAB = pluginPanelTabKey(pluginKey, 'todos')

export function isLegacyDirectoryTodoCommand(
  command: { pluginKey: string; id: string } | null
): boolean {
  return command?.pluginKey === pluginKey && command.id === 'todos.show'
}
