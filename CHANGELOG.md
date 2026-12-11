# Changelog

## Unreleased

- Add the independent Help MCP plugin with documentation by topic and a compact topic catalog. Keep Todo tool descriptions short and share detailed documentation with `orc todo help --topic <name>`. New folder Codex launches receive the Help server automatically.

- Add atomic Todo tree updates through `orc todo update-tree <file>` and the native MCP API. Preserve existing task IDs, validate final task order and statuses, and reject concurrent changes using the caller's last list snapshot.

- Remove the Projects and Workspaces section from the left sidebar, including its workspace creation and project import controls.

- Keep the open directory session connected when switching folders. Reuse its tab and terminal process when returning.
- The previous `docs/TASKS.md` checklist is obsolete. Remove its completed items and use the native Orc Todo as the current backlog.

- Keep open terminal sessions and the selected tab when switching between folders.

- Name pasted image and text files with the orc- prefix.

- Fix image paste on Electron 44 by adapting clipboard reads to its asynchronous API while retaining temporary image files.

- Remove the Agents sidebar panel and bot navigation, and the Agents, Agent Session Search, Bots and Orchestration sections from Settings.

- Connect Codex folder conversations to the native Todo through a local MCP server, with automatic approval scoped to the Todo tools.
- Use the conversation folder as the Explorer root across terminal, editor, and browser tabs. The Explorer supports file actions, name and content search, clipboard and file manager actions, drag and drop, and undo and redo.
- Add `orca todo help`, display-number shortcuts, and `orca todo advance` to the standard CLI. The bundled agent guide points to the detailed help for Todo work.
- Highlight the active Todo task with a tinted row and an outlined glow. Click the row to change its status.
- Keep Todo task organization in the agent CLI. The sidebar displays tasks and lets users change their status. Agents can insert tasks before, after, or under existing tasks using their IDs, and the Todo recalculates the display numbers.
- Enforce task order when changing Todo statuses. The panel and CLI report the tasks that block a change.
- Add subtasks from the native Todo CLI with `orca todo add <text> --depth <n>`.

- Open the Todo sidebar automatically when entering a directory conversation. Switching terminal tabs keeps the current sidebar selection.

- Route the old Tarefas plugin panel and its status-bar button to the built-in Todo, including profiles that still have the plugin installed.

- Switch directories to see their own Todo lists in Orc's built-in sidebar. Agents can use `orca todo` to import an existing OpenCode, Codex, or Orca list into an empty directory list.

- Open a conversation in a selected local directory and return to it from In Progress without adding a project, workspace, or Git worktree.
- Rename folder conversations and move them between board phases. Names and phases survive reopening the application.
- Open folder conversations in the Orca terminal with `codex resume --last` in the selected directory.
- Use the native terminal tab bar in folder conversations. Folder rows show active terminals and support right-click actions to sleep, pin, rename, move, or remove them.
- Keep the right sidebar available while folder terminals are open, with Git-only panels hidden.
- Open Codex directly in folders with no saved sessions. Reopening a folder waits for its Orca terminals to exit, then resumes the latest saved Codex conversation.

<!-- Verification gap: the previous reopening check reattached live terminals. It missed closing every tab and reopening while a previous session could still hold a writer lock. -->
