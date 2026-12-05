# Working in this repository

This project is developed by one person and Claude, in a single thread.

## Git

- Always work directly on `main`. Do not create branches or pull requests.
- Checkpoint progress with a commit at each meaningful step: a resolved POP loop round, a doc decision, a working feature, a fix. Do not let unrelated work pile up in one commit.
- Commit messages are expressive: a subject line that says what changed and why it matters, then a body explaining the decision, its reason, and anything left open. Someone reading `git log` should be able to follow the project's history without the conversation.

## Worktrees

- Do not use worktrees for normal work.
- The one exception is `/pop-implement --strict`, whose independent implementations need isolation. Their results are compared, the chosen one is brought onto `main` as an ordinary commit, and every worktree and its branch are removed in the same step.
