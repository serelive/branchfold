# Development and testing

Use the Node version in [`.nvmrc`](../../.nvmrc), or Node 22.12+ as declared in [package.json](../../package.json). `npm ci` installs the committed lockfile. `npm run build:extension` includes the website build and TypeScript checks.

[CI](../../.github/workflows/ci.yml) runs `npm ci`, `npm test` and `npm run build:extension` for pull requests targeting `main`, pushes to `main` and manual runs. There is no documentation check in CI. GUI tests require a local browser or VS Code and are not part of CI. After a VS Code test, check that `.tools/vscode-integration.json` has a fresh success result; do not rely only on the process exit code.

## Local checks

```sh
npm test
npm run build
npm run preview
```

Tests cover tree operations, editor interactions, structured Markdown conversion, explicit saves, conflicts, storage, and recovery. The build type-checks TypeScript and generates `dist/`; preview serves that production build locally.

## Interaction checks

For the real-browser regression suite, install Firefox and geckodriver and use Python 3. Start these in separate terminals:

```sh
npm run dev -- --port 5174 --strictPort
```

```sh
geckodriver --host 127.0.0.1 --port 4444
```

Then run:

```sh
python3 tests/browser_regression.py
```

Run `python3 tests/browser_markdown.py` against the same test servers for Markdown conversion, unchanged browser input files, workspace tab management, clipboard, subtree moves, queue reordering, Gantt row alignment, local time expansion and quarter-hour edits, goal connections and reload. To exercise the actual VS Code save and undo path after `npm run build:extension`:

```sh
code --extensionDevelopmentPath="$PWD/extension" \
  --extensionTestsPath="$PWD/tests/vscode.integration.cjs" \
  --user-data-dir="$PWD/.tools/vscode-test-profile" \
  --extensions-dir="$PWD/.tools/vscode-test-extensions" \
  --disable-extensions --skip-welcome --skip-release-notes --wait
```

The VS Code test uses a temporary document and writes its results to `.tools/vscode-integration.json`.

The suite uses disposable task data and a separate headless Firefox profile. It covers keyboard entry, pointer gestures, scrolling, imports, history, and reload, and saves artifacts under ignored `.tools/browser-regression/`. Stop the test servers when finished. Desktop shortcuts and IME behavior also benefit from hands-on testing on your system.

Run `python3 tests/browser_clipboard.py` against the same servers for native copy/cut/paste/undo and startup folding. It uses a disposable Firefox profile.

Optional Firefox suites also include `tests/browser_appearance.py` and `tests/browser_website_refinements.py`. Some scripts retain historical UI expectations; inspect failures against current behavior and update stale assertions when changing the relevant UI. Report which suites actually ran.

Run `python3 tests/browser_child_shortcuts.py` against the same servers to verify Enter placement, Shift+Tab outdenting, editing focus and navigation with C and Alt+C.

For timeline changes, include undated rows, folded branches, uneven time scales and overlapping deadlines. Check that line and handle positions remain aligned after a workspace move. For persistence changes, test both backup versions, stale previews, failed writes and recovery with [backup tests](../../tests/backup.test.ts) and disposable files.

## Repository map

- `web/`: shared React editor, task operations, Markdown conversion, browser storage.
- `extension/`: VS Code document host and explicit-save/conflict handling.
- `tests/`: domain/component tests, optional Firefox scripts, VS Code integration test.
- `scripts/`: extension build tooling.
- `src/branchfold/` and `pyproject.toml`: retained Python scaffold, separate from the application runtime. Browser scripts use Python's standard library.

## Local fixtures

Use disposable documents for save/import tests. The ignored `sandbox/` is an independent project root. Keep its files and links inside it. Reserve `materials/` for ignored local files. Choose a private folder outside the checkout for automatic browser backups. The legacy `material/branchfold-backup.json` path remains ignored. Use synthetic checklists in CI.
