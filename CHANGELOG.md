# Changelog

## Unreleased

- Open a conversation in a selected local directory and return to it from In Progress without adding a project, workspace, or Git worktree.
- Rename folder conversations and move them between board phases. Names and phases survive reopening the application.
- Open folder conversations in the Orca terminal with `codex resume --last` in the selected directory.
- Use the native terminal tab bar in folder conversations. Folder rows show active terminals and support right-click actions to sleep, pin, rename, move, or remove them.
- Keep the right sidebar available while folder terminals are open, with Git-only panels hidden.
- Open Codex directly in folders with no saved sessions. Reopening a folder waits for its Orca terminals to exit, then resumes the latest saved Codex conversation.

<!-- Verification gap: the previous reopening check reattached live terminals. It missed closing every tab and reopening while a previous session could still hold a writer lock. -->
