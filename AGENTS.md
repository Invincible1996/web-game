# Project Workflow Rules

## Auto-Commit and Push After Successful Build

- Whenever code changes are completed and a build verification command (e.g., `npx tsc --noEmit && npm run build` or `npm run build`) succeeds, automatically stage the reviewed files, create a Git commit, and `git push` to the current remote branch (`origin/main`) to trigger a new Vercel deployment — do not wait or ask for confirmation first.
- Follow Conventional Commits (`<type>: <subject>` without parentheses scope) and match the repository's commit language (English).
- Only stage files belonging to the current task; never commit unrelated changes, secrets, or ignored/accidental artifacts.
