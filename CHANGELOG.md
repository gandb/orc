# Changelog

## Unreleased

- Enforce task order when changing Todo statuses. The panel and CLI report the tasks that block a change.
- Add subtasks from the native Todo CLI with `orca todo add <text> --depth <n>`.

- Open the Todo sidebar automatically when entering a directory conversation. Switching terminal tabs keeps the current sidebar selection.

- Route the old Tarefas plugin panel and its status-bar button to the built-in Todo, including profiles that still have the plugin installed.

- Create and manage tasks in Orc's built-in directory sidebar. Switch directories to see their own lists, or import an existing OpenCode, Codex, or Orca list into an empty directory list. Agents can manage the same list with `orca todo` from the directory.

- Open a conversation in a selected local directory and return to it from In Progress without adding a project, workspace, or Git worktree.
- Rename folder conversations and move them between board phases. Names and phases survive reopening the application.
- Open folder conversations in the Orca terminal with `codex resume --last` in the selected directory.
- Use the native terminal tab bar in folder conversations. Folder rows show active terminals and support right-click actions to sleep, pin, rename, move, or remove them.
- Keep the right sidebar available while folder terminals are open, with Git-only panels hidden.
- Open Codex directly in folders with no saved sessions. Reopening a folder waits for its Orca terminals to exit, then resumes the latest saved Codex conversation.

<!-- Verification gap: the previous reopening check reattached live terminals. It missed closing every tab and reopening while a previous session could still hold a writer lock. -->
