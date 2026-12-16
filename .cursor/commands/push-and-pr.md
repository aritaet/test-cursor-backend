# Push to GitHub and create PR

Push the current work to GitHub and open a pull request.

## Steps

1. Inspect git status, staged/unstaged diffs, and recent commit messages.
2. If there are uncommitted changes the user intends to include:
   - Stage the relevant files (never stage secrets such as `.env`).
   - Create a commit with a concise message focused on **why**, matching the repo style.
3. Ensure you are on a feature branch (create one from the base branch if currently on `main`/`master` with new work).
4. Push the branch to `origin` with `-u` if it has no upstream yet.
5. Create a PR with `gh pr create` using:
   - A clear title summarizing the change
   - A body with **Summary** (1–3 bullets) and **Test plan** (checklist)
6. Return the PR URL when done.

## Constraints

- Do not force-push to `main`/`master`.
- Do not amend commits unless the project's amend rules are fully met.
- Do not skip git hooks.
- Do not update git config.
- If anything is ambiguous (base branch, scope of files, or whether to commit), ask before proceeding.
