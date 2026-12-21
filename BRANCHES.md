# Branchfold development tree

Current focus: verify automatic browser backup permissions and recovery with a native folder picker.

Issues and PRs hold individual discussions. This tree tracks milestones, not Git branches or automatic authorization. See [product direction](docs/development/product/decisions.md) and [completed branch-1 history](docs/archive/BRANCHES_b1_v3.md).

- [x] Establish the Markdown-native direction
  - [x] Preserve the original [prototype tree](docs/archive/BRANCHES_v3.md)
  - [x] Implement shared Markdown/JSON editing and VS Code explicit saves
  - [x] Add conflicts, draft recovery, undo, and compatible backups
- [x] Refine the shared outline workflow
  - [x] Add keyboard/drag movement, subtree focus, completion, and selection
  - [x] Insert directly below the edited row with Enter and retire Ctrl+Enter and Ctrl+Alt+Enter. Verify [keyboard behavior](tests/childShortcuts.test.tsx) in both hosts.
  - [x] Add directory paths, icons, indicators, themes, and Chinese controls
  - [x] Add multiple tool annotations and editable lists
- [x] Merge the first PR and deploy the browser app to Pages
- [ ] Establish a maintainable public repository
  - [x] Consolidate current guidance and archive superseded reports
  - [x] Separate [user help](docs/user/index.md), [development references](docs/development/index.md) and historical records, and link documentation checks to the PR process
  - [x] Add contribution and issue/PR templates; refine ignore rules
  - [x] Add PR/main CI for tests, types, and both builds
  - [x] Validate locally: 81 tests, TypeScript and both builds; check active documentation links, YAML syntax, and ignore rules
  - [x] Adopt MPL-2.0 (license added and committed by the maintainer)
  - [x] Confirm the first GitHub CI run after push (maintainer confirmed, 2026-10-31)
  - [ ] Consider requiring CI checks through a main-branch ruleset
  - [x] Add a basic [security policy](SECURITY.md) with conditional reporting instructions
  - [ ] Configure private security reporting before documenting it as available
- [ ] Connect a task to project work
  - [ ] Attach and open project-relative files using ordinary Markdown links
  - [ ] Test document-relative paths, spaces, encoding, moved/missing files
- [ ] Evaluate the complete workflow in a real repository
  - [ ] Compare reading, focusing, renaming, and opening artifacts with direct Markdown editing
  - [ ] Verify current keyboard, pointer, narrow-layout, IME, and recovery behavior in both hosts
  - [ ] Record benefits and friction, then choose the next small improvement

- [x] b2: initial interaction refinements
  - [x] Fold checked branches whose descendants are all finished on opening/import
  - [x] Add copy, cut, paste with undo and preserve native text editing
  - [x] Validate 91 tests, both builds, native Firefox shortcuts, and VS Code webview integration; update the [b2 implementation reference](docs/archive/b2_implementation.md)

- [x] b2: selection and deferred movement
  - [x] Insert an inside drop as the target's first child
  - [x] Add Ctrl/Cmd-click toggles and Shift-click ranges with group clipboard and selection undo
  - [x] Keep pre-cut sources in place until a valid paste; mark them and support cancellation
  - [x] Validate 98 tests, both builds, native Firefox selection/clipboard/drag, and VS Code webview integration; update the b2 reference

- [x] b2: expose Focus subtree as a ↗ row button and space the + Tool label in both hosts

- [x] b2: deadline fire waves (historical implementation; retired below)
  - [x] Add date metadata, contextual assignment, and source-preserving deadline updates
  - [x] Render overlapping subtree waves on a shared local-calendar scale
  - [x] Validate persistence, structural edits, overlap, and row alignment; update stable references

- [x] b2: refine deadline artwork with muted outlined flames, theme-aware colors, and badge-style dates; verify light/dark Firefox layout and both builds

- [x] b2: retire deadline UI and metadata behavior; add first/last-child shortcuts in editing and navigation

- [x] b3: add [independent browser workspaces](docs/development/architecture/shared-editor.md#browser-workspaces)
  - [x] Keep existing data in Main and support creation, switching, renaming, and confirmed deletion
  - [x] Isolate tasks, tool lists, history, view state, imports, and exports
  - [x] Verify 114 automated tests, both builds, Firefox workspace and clipboard interactions, and VS Code document integration
  - [x] Drag selected subtrees to an existing or new workspace, with paired undo and redo
  - [x] Verify 119 automated tests, both builds, and Firefox drag, keyboard, and reload behavior
  - [x] Recheck VS Code integration. The webview loaded and native undo restored the original file during b4 validation.

- [x] b4: simplify the [shared editor](docs/development/architecture/shared-editor.md#editing-and-display)
  - [x] Combine workspace navigation, reduce repeated row controls and move key hints into Shortcuts
  - [x] Compact Settings, group file actions by format and fold tool management
  - [x] Verify light and dark themes, English and Chinese, narrow rows, workspace drag and VS Code integration
  - [x] Restore leaf greens on white, distinguish switch states and keep workspace tabs in creation order

- [x] b5: add the [time queue](docs/development/architecture/shared-editor.md#time-queue)
  - [x] Group tasks under fixed dates across named browser workspaces or within a VS Code document
  - [x] Drag branches onto dates, reorder within a day and reschedule without moving the original tasks
  - [x] Persist dates and positions in Markdown and JSON with undo and redo
  - [x] Verify 128 automated tests, both builds, Firefox dragging and reload, and VS Code integration
  - [x] Complete and reopen queued tasks across workspaces and in VS Code. Verify 130 tests, both builds, Firefox gestures and VS Code undo.

- [x] Replace row commands with [drag actions](web/DragActions.tsx) in both hosts
  - [x] Drop onto tool tags, focus a subtree, or delete a cell or branch with undo
  - [x] Keep sibling and child shortcuts and add keyboard access to tools, focus and cell deletion
  - [x] Verify 131 automated tests, both builds, six Firefox suites and VS Code integration

- [x] b6: separate [long-term goals](docs/user/guide/planning.md#long-term-goals) from deliverable projects
  - [x] Connect goals across levels many-to-many and link terminal goals to root projects only
  - [x] Share one map across browser workspaces and follow moved projects through undo and redo
  - [x] Keep document maps in VS Code Markdown, exports and recovery drafts
  - [x] Verify 138 tests, TypeScript, both builds, six Firefox suites and VS Code integration

- [x] Refine [goal map interactions](docs/user/guide/planning.md#long-term-goals)
  - [x] Reorder goals and projects within and across layers with workspace-style handles and keyboard controls
  - [x] Highlight valid connections and undo a move together with any invalidated links
  - [x] Edit titles in place and persist custom layouts across reloads and Markdown saves
  - [x] Verify 142 tests, both builds, six Firefox suites and VS Code integration

- [x] Improve [goal map layout and editing](docs/user/guide/planning.md#long-term-goals)
  - [x] Add Shift+Enter for siblings, drag deletion and removal of empty layers
  - [x] Highlight descendant paths, match workspace border thickness and shorten links across layers
  - [x] Center card stacks and reduce crossings with undoable reordering within layers
  - [x] Verify 147 tests, TypeScript, both builds, six Firefox suites and VS Code integration
  - [x] Trace ancestors and descendants in workspace green, including shared paths. Verify colors in Firefox and branch isolation in [selection tests](tests/goals.test.tsx).
  - [x] Merge the goal map into `main` and verify 148 tests, TypeScript, the extension build and the GitHub Pages build

- [x] Refine goal layers and alignment
  - [x] Keep the new-layer form compact beside tall columns, center stacks by default and offer **Align to top**
  - [x] Link goals across skipped layers and keep valid links through moves, auto-layout and document reloads
  - [x] Verify 149 tests, TypeScript, both builds, the Firefox Markdown suite and VS Code integration
  - [x] Merge the goal layer fixes into local `main`

- [x] b7: [archive finished projects and hide finished subtasks](docs/user/guide/editing.md#archive-projects-and-hide-subtasks)
  - [x] Add separate three-way filters, reversible drag targets and keyboard access in both hosts
  - [x] Keep archived projects out of Goals and preserve links, dates and task data through restoration
  - [x] Allow checked and unchecked leaf projects to use Archive and reserve Hide for checked subtasks. Verify drag and undo in Firefox.
  - [x] Expand only the first visible project on entry and keep selection visible
  - [x] Verify 155 tests, TypeScript, both builds, six Firefox suites and VS Code integration
  - [x] Document [Markdown storage](docs/user/reference/markdown-storage.md) for tasks, queues, archives and goal maps across both hosts
  - [x] Merge into main and confirm CI and GitHub Pages deployment for `8f30c44`

- [x] b8: [export task outlines as PDF](docs/user/guide/files.md#export-a-pdf)
  - [x] Export the workspace, containing project or selected subtree in the browser and VS Code
  - [x] Keep goal maps and queues in Markdown and JSON backups, outside the PDF export scope
  - [x] Drag a handle to export its whole branch with dates, tools and completion marks
  - [x] Verify 159 tests, web and extension builds, Firefox drag exports, VS Code file writes and bilingual PDF rendering
- [x] b8: [export one workspace or all information](docs/user/guide/files.md#import-and-export-task-trees)
  - [x] Filter ancestor goals and queue entries independently in Markdown and JSON
  - [x] Restore ordered workspaces, tool lists and a shared goal map from one file after preview
  - [x] Verify 175 tests, TypeScript, both builds, Firefox downloads and restores, and VS Code integration
  - [x] Merge b8 into main and verify CI and GitHub Pages for `4a5bf32`
- [ ] Review PDF exports, single-workspace sharing and full backup recovery with real plans

- [x] b9: [inherit queue tags from ancestor tasks](docs/user/guide/schedule.md#give-queued-tasks-context)
  - [x] Add, change and remove a branch tag by dragging or pressing Q
  - [x] Derive tags from the current path, preserving explicit tags in Markdown and JSON with queue data
  - [x] Verify 178 tests, TypeScript, both builds, Firefox drag and keyboard interactions, and VS Code inheritance and undo
  - [x] Merge b9 into main and verify CI and GitHub Pages for `f735ec2`

- [x] b10: [separate deadlines from scheduled work](docs/user/guide/schedule.md#deadlines)
  - [x] Assign, reorder and clear deadlines independently of scheduled dates
  - [x] Show the due date during scheduling and warn when dragging past it
  - [x] Preserve both date lists in Markdown and JSON with independent export controls
  - [x] Verify 184 tests, TypeScript, both builds, Firefox drag and layout checks, and VS Code integration
  - [x] Add an optional deadline display in Queue and remember the choice locally. Verify same-day entries, independent scheduling, Firefox layouts and VS Code.
  - [x] Flag tasks with their own or an ancestor’s deadline and verify both dates through focus, moves and undo.
  - [x] Match the leaf stroke, offer three deadline flag modes and expand either queue to a full page. Verify 193 tests, both builds, Firefox and VS Code.
  - [x] Merge b10 into local main at `766bd82`.

- [x] b11: [Gantt chart prototype](docs/user/guide/schedule.md#gantt-chart)
  - [x] Group tasks with explicit deadlines by workspace and project. Mark each deadline at the right edge of the due day.
  - [x] Drag either end or enter dates to change the Queue start and optional planned end independently of the deadline.
  - [x] Verify 196 tests, both builds, Firefox drag, date entry, undo and reload, and VS Code integration.

- [x] Refine workspace tabs and the [Gantt timeline](docs/user/guide/schedule.md#gantt-chart)
  - [x] Switch, reorder, rename, create and delete workspaces directly. Verify Firefox drag, confirmation, persistence and existing task transfers.
  - [x] Align the timeline with every visible tree row and support local refinement, merging periods and global scale changes.
  - [x] Edit and round-trip optional quarter-hour times, with existing date-only plans intact.
  - [x] Verify 200 tests, TypeScript, both builds, Firefox interactions and deep row alignment, and VS Code integration.

- [x] Refine [Gantt time points and intervals](docs/user/guide/schedule.md#schedule-a-task)
  - [x] Align squares and handles with period boundaries. Long-press a period to expand it. Click a child circle to fold its parent and drag directly between squares to draw an interval.
  - [x] Save both endpoints in one edit and show optional descendant intervals and subtree deadline bars.
  - [x] Verify 202 tests, both builds, Firefox drawing and keyboard undo, nested deadline alignment and VS Code integration.
  - [x] Mark the current period across all rows, show only explicit endpoints and clear an interval with Backspace. Verify 204 tests, both builds, Firefox and VS Code.
  - [x] Draw paired time markers and move a selected endpoint or whole interval by pointer or keyboard. Verify 207 tests, both builds, Firefox and VS Code.
  - [x] Fill the current-period and deadline bars while keeping their width and alignment.
  - [x] Mirror the visible tree beside the timeline, highlight selection and distinguish root, branch and leaf intervals. Verify 217 tests, both builds, Firefox hierarchy and alignment in light and dark themes, and VS Code integration.
  - [x] Double-click either time header to change both scales. Long-press a lower period to expand it and click a child period to fold its parent. Verify both gestures in Firefox.
  - [x] Add Day / Hour and Hour / Quarter, color nested periods, align scale controls and move descendant previews to Settings. Track local time with a locator and mark today in both date lists. Verify 222 tests, both builds, Firefox and VS Code integration.
  - [x] Keep both zoom buttons stationary across all five scales. Verify their positions in Firefox at three viewport widths.
- [x] Add [All and Deadlines views](docs/user/guide/workspaces.md#browse-across-workspaces) across browser workspaces
  - [x] Show dated children as roots and under their parents. Keep edits synchronized without adding metadata.
  - [x] Protect root placement and allow subtask moves across projects with shared undo. Test [matching IDs, stale edits and storage rollback](tests/workspaceViews.test.tsx).
  - [x] Verify 215 tests, TypeScript, both builds, Firefox drag and keyboard regressions, and VS Code integration.
  - [x] Sort deadline roots by due date and queue order. Verify direct Gantt drags and parent folding in Firefox, 217 tests, both builds and VS Code integration.
  - [x] Hide finished roots and descendants in Deadlines. Preserve completion previews, undo and keyboard moves among visible siblings. Verify 221 tests, both builds, Firefox and VS Code integration.

- [x] Merge the Gantt branch into main at `3e8d80e`. Confirm GitHub CI and Pages deployment.
- [x] b12: [Eisenhower Matrix prototype](docs/user/guide/planning.md#eisenhower-matrix)
  - [x] Prototype a searchable list of unfinished tasks across workspaces or from the open document.
  - [x] Classify tasks manually by dragging or using the keyboard. Preserve dates, tree structure, undo and [Markdown and JSON round trips](tests/matrix.test.tsx).
  - [x] Verify 226 tests, both builds, Firefox drag and narrow layout, and VS Code classification and undo.
  - [x] Replace the flat list with the active outline. Filter all four editable quadrants by workspace, All or Deadlines and expand any quadrant to fill the page.
  - [x] Store urgency and importance on the assigned branch, lock inherited priorities and clear old choices throughout the subtree. Read legacy assignments and add a label toggle.
  - [x] Show inherited tags in the Deadlines tree, even when the ancestor is outside the view.
  - [x] Verify 230 tests, both builds, both Firefox suites and VS Code integration. Cover nested deadlines, duplicate workspace IDs, drag assignment and full-page editing.
  - [x] Simplify panel rows to completion, source navigation and root positioning. Keep editing in the tree and cycle the second navigator button through Deadlines and the four quadrants.
  - [x] Verify 232 tests, both builds, Firefox navigation and drag regressions, and VS Code integration.
  - [x] Replace cycling with a direct view picker. Fold Matrix branches independently and keep tags, tools and deadline flags visible. Verify 233 tests, both builds, both Firefox suites and VS Code integration.
  - [x] Return to the source document when revealing Queue and Deadlines entries from filtered VS Code views. Verify navigation in the webview.
  - [ ] Try the Matrix panel with a real backlog. Check root reordering and the view picker on touch devices.
- [x] Add [automatic backups](docs/user/guide/files.md#automatic-backups) outside the project and retain Git protection for private materials.
  - [x] Check pre-save Markdown bytes, failed writes and external edit conflicts. Verify full JSON snapshots, updates and stopping in a disposable browser directory.
  - [x] Coordinate backup destinations across tabs and keep status pending during overlapping edits. Verify [delayed writes](tests/backup.test.ts) and two Firefox tabs with and without change notifications.
- [ ] Verify native folder selection, permission renewal and recovery on a browser with directory access.
- [x] Integrate the browser backup fixes in [PR #4](https://github.com/serelive/branchfold/pull/4) and establish the [product version convention](CONTRIBUTING.md#product-versions) starting at `v0.2.0`.
