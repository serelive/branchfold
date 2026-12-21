# Contributing to Branchfold

Bug reports, documentation improvements, and focused patches are welcome. For larger features, open an issue describing the workflow improvement before building it.

## Issues and discussion

Use the bug or feature template. Include reproduction steps, expected/actual behavior, browser or VS Code version, and a small synthetic task document where useful. Remove private tasks, paths, and credentials. Search existing issues first.

Be respectful and constructive. Discuss the behavior or proposal, explain disagreements, and help others reproduce problems.

## Develop and check

Start from current `main`. Fork first if you need write access, clone your fork and sync its main branch. For a direct checkout with Git, Node and npm installed, a typical change starts like this.

```sh
git clone https://github.com/Serelive/branchfold.git
cd branchfold
git status --short --branch
git switch main
git pull --ff-only
git switch -c docs/improve-help
npm ci
```

Use a short-lived branch appropriate to the change. Keep implementation and tests focused. Follow [development and testing](docs/development/testing.md) for runtime versions and GUI checks. For code changes run `npm test` and `npm run build:extension`. Preserve IME input, undo, import recovery and conflict handling. Exercise affected interactions in a real browser and VS Code where applicable. For documentation alone, check instructions, paths, anchors and navigation. Run builds if tooling consumes changed paths.

## Assess documentation impact

Update [help](docs/user/index.md) for user-visible changes, [product decisions](docs/development/product/decisions.md) for agreed constraints and [technical references](docs/development/architecture/shared-editor.md) for data or implementation contracts. Keep the [feature index](docs/development/feature-index.md) current when scope or status changes. If no update is needed, say why in the PR.

Use [BRANCHES.md](BRANCHES.md) for milestones and open work. QuickFix needs no report. QuickFeature updates the affected references. If a review document is requested, prefix it with the round identifier from the task tree. Honor explicit re-review gates. Carry lasting decisions and unresolved issues forward before indexing raw records in the [archive](docs/archive/README.md).

## Prepare a pull request

Inspect the diff, stage only related changes and run `git diff --cached --check`. Include lockfiles for dependency changes. Exclude private fixtures, credentials, builds and editor state. Commit validated work with a clear imperative subject.

The contributor can push the branch with `git push -u origin HEAD` and open a PR against `main`. Use a draft while work is incomplete. Mark it ready with intent, observed behavior, checks run and omitted, documentation impact and risks. Link related issues. Further pushes update the same PR.

Agents follow [AGENTS.md](AGENTS.md). The maintainer controls branch changes, pushes, PR creation and updates, integration and publication. Each requires explicit authorization for an agent.

## Review and integrate

Use proportionate review. For substantial changes, ask a fresh reviewer to compare the actual base and head, inspect surrounding code, requirements and tests, and distinguish local edits. Review-only agents leave the tree unchanged and report findings locally with severity, location, impact and remedy. Self-review is separate from independent review.

Resolve material findings, repeat affected checks and re-review material fixes. Persistence, migration, destructive operations and compatibility changes need targeted regression and recovery tests and independent review of the final changes. If those checks are incomplete, the maintainer decides whether to defer integration or explicitly accept the recorded risk.

The maintainer reviews the diff and CI results and decides when to integrate. Prefer squash for exploratory commits. Keep useful independent commits where appropriate. A low-risk QuickFix may go directly to integration by explicit maintainer choice. Keep spikes separate until promoted. Avoid rewriting shared history.

A push to `main` starts [Pages deployment](docs/development/deployment.md) independently of CI. PR checks do not publish. Check the deployment result separately. After merging, update local `main` with `git pull --ff-only`.

## Product versions

Branchfold product releases use `v0.x.y` starting at `v0.2.0`. Write `0.x.y` in the [application manifest](package.json), [extension manifest](extension/package.json) and root package entries in [package-lock.json](package-lock.json). Include the leading `v` in the matching Git tag.

- One development branch and its PR form one change set. After each ordinary feature or bugfix PR merges into `main`, increment `y` once in merge order, regardless of the commit count. The next ordinary release after `v0.2.0` is `v0.2.1`.
- For a validated product milestone, increment `x` and reset `y` to zero. For example, `v0.2.7` advances to `v0.3.0`.
- Reserve `v1`, `v2` and `v3` for historical references. Preserve the archives, existing `prototype-v3` tags and the independent Markdown and JSON backup format versions.

After integration, sync `main` and check the latest release tag. Update both manifests and the npm lockfile together, run the [checks](docs/development/testing.md), and commit the version update. Tag that commit. Verify the remote branch, tag target and [deployment](docs/development/deployment.md#verify-a-release). Keep existing tags intact.

The project uses [MPL-2.0](LICENSE). For vulnerabilities, follow the [security policy](SECURITY.md).
