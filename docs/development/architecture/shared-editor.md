# Shared task editor

Branchfold uses the same task editor in the browser and VS Code. Markdown and version-1 JSON imports produce the same working tree. The [version-2 review](../../archive/b1_v2_review.md) established this workflow; the accepted [version-3 re-review](../../archive/b1_v3_review-r1.md) adds tool annotations.

## Import and export

Single-tree import copies checklist tasks, their first-paragraph labels, completion, order, and ancestry. Headings, separate notes, ordinary lists, and code examples are omitted. Inline links and formatting remain literal title text. Single-tree imports offer append or replace, preview, cancellation, and undo. Appended tasks receive fresh internal IDs. Directory guides, ancestor titles, and leaf drawings start enabled.

Markdown export writes standard checklist lines with two-space nesting. Titles are escaped to preserve literal punctuation, whitespace, and Unicode. Tools, priorities, queue dates, deadlines, visibility marks and goal links share one trailing annotation. JSON backups retain the complete working tree, including tool labels. Neither format requires metadata on ordinary tasks.

The [backup adapter](../../../web/backup.ts) supports two browser scopes. Current workspace exports a single Markdown tree or version-1 JSON. It follows project links through every parent goal, keeps the resulting subgraph and converts project references to local root IDs. All information exports one version-2 backup with ordered workspaces and one shared map. Turning off the queue removes scheduled dates, planned ends, order and queue tags from the exported tasks at every depth. The independent deadline switch filters out `deadlineDate` and `deadlineOrder`. Turning off goals omits links, definitions and map positions. The same switches filter VS Code document exports independently of Save.

Single-tree imports apply to the active tree and leave its map in place. All-workspace backups have a separate replacement preview and no undo. The file picker accepts up to 16 MiB for these backups and 2 MiB for single trees. The reader checks workspace names, IDs, trees, catalogs and map references before offering restore. Confirmation checks for storage changes since preview, writes the workspace index last and clears cached sessions on success. A failed write rolls back prior writes that still match this operation. See [the file formats](../../user/reference/markdown-storage.md#browser-workspace-backups).

### Automatic backups

The [browser backup writer](../../../web/automaticBackup.ts) stores a directory handle in IndexedDB. It resumes only with write permission. A BroadcastChannel signals folder changes to other tabs. Each writer checks the saved handle under a Web Lock before opening and committing its stream. Folder changes take the same lock. A stale writer aborts even if it missed the notification.

Successful local writes and storage events advance the revision immediately and debounce the export. Each tab validates version 2 JSON against the import format and size limit and serializes its writes. Only the latest revision can report success. Reload and full restore rotate the destination. [Backup tests](../../../tests/backup.test.ts) cover delayed writes, stale destinations, failures and restore across workspaces.

The [extension host](../../../extension/extension.mjs) writes the original bytes to exclusive timestamped files under global storage, grouped by a hash of the source URI. The [save controller](../../../extension/controller.ts) checks disk and editor state again after backup. A failed backup prevents replacement. Check the original bytes, including BOM and line endings, with the [VS Code integration suite](../../../tests/vscode.integration.cjs).

### PDF snapshots

The [PDF renderer](../../../web/pdf.ts) reads the current working tree, including unsaved edits. Settings resolves the active task against the full tree to export its project, its subtree or the whole workspace or document. A drag starts at the dragged node. Filtering, folding and focusing leave the export contents unchanged. Scheduled dates appear beside tool labels and visibility marks. The queue and goal graph are separate views.

Both hosts generate searchable A4 pages locally. The browser downloads a PDF blob. The extension passes the bytes to the host for a separate Save As operation. The renderer loads on demand and embeds a subset of the bundled Noto Sans SC font for text beyond basic Latin. Unsupported characters appear as Unicode codes such as `[U+1F680]`. The [build](../../../vite.config.ts) ships the font license with the assets.

## Browser workspaces

The tabs follow the saved workspace order. Each reserves space for its larger, bold active label so switching keeps neighboring tabs in place. Click a name to switch, double-click to rename or drag to reorder. Dropping a tab on the delete target asks for confirmation. Deletion checks the saved workspace list and any cached task tree before removing the tree and tool catalog. The [workspace switcher](../../../web/WorkspaceSwitcher.tsx) manages a local list of names, stable IDs, and the last active ID. The [storage adapter](../../../web/storage.ts) reads the original browser tree and tool list as **Main** at their existing keys. New workspaces use ID-specific keys. Renaming changes only the list.

The browser mounts one editor at a time. Switching saves selection, focus, nested folds, display choices and undo history in memory. Returning restores them if the stored tree still matches and resets the root folds. Reload clears this session state. Pending cuts and import previews end on switching. Failed task saves keep the editor open for export. An unreadable tree pauses editing in that workspace while the others remain accessible. VS Code continues to use one document per editor.

The [All and Deadlines projections](../../../web/workspaceViews.ts) read the same source forests as the queue. All follows workspace and project order. Deadlines groups unfinished tasks from the filtered outline by explicit due date, earliest first. Roots within each day follow the deadline queue order. Children keep their outline order. A row key pairs the displayed root with the task so overlapping branches can fold and select independently.

Deadlines omits finished roots and children. A long press previews completion across all appearances until release. Committing hides the rows and preserves their dates in the queue. Keyboard moves use visible siblings to choose a destination, then update the source tree.

Tree operations use the complete forests, including hidden branches and undated ancestors. The editor keeps the real roots in place, saves only changed forests and records one shared undo step. Temporary IDs distinguish identical imports. A move that would duplicate an ID in the destination gives the incoming task a fresh ID. Neither view adds a workspace or a metadata field.

Drag a handle onto the sticky workspace strip to move selected subtrees. The **+ New workspace** drop target takes its name from the first moved root, adding a numeric suffix for duplicates. The [move operation](../../../web/workspaceMoves.ts) appends non-overlapping roots in document order and remaps conflicting IDs. It checks both saved trees, writes the destination first, and restores its previous contents if the source write fails. Local storage has no multi-key transaction, so an interrupted write can leave a duplicate. Use one editing tab at a time.

Each workspace records the same move in its history. Undo and redo update both trees when the move is next in both histories. This protects newer edits in either workspace. Undo returns tasks to their original locations and retains any workspace created by the drop.

## Finished work

[Outline filtering](../../../web/outlineOperations.ts) applies the project and subtask preferences independently before subtree focus. Roots use `archived`. A root with no children can be archived without changing its completion state. Other projects must be checked first. Only checked subtasks use `hidden`. The marks travel with the task through Markdown, JSON and recovery drafts.

```markdown
- [x] Submit proposal <!--branchfold:{"archived":true,"tool":"VSCode"}-->
  - [x] Collect feedback <!--branchfold:{"hidden":true}-->
```

Dragging a handle or pressing **H** toggles the appropriate mark in one undo step. Reopening clears the mark on that item. Filters default to hiding marked items and persist locally. Completion previews keep the row under the pointer until release. The queue keeps scheduled entries and can reveal a filtered path temporarily.

The goal map excludes archived roots from visible cards and paths. Their IDs still count as existing projects when clearing missing links. Layers holding archived projects stay in the map. Restoring a project exposes its saved links again.

## Long-term goals

The [goal map](../../../web/GoalMap.tsx) is a separate view. The [graph rules](../../../web/goals.ts) store a title, level, parent IDs and project references for each goal. A parent must be in an earlier layer than its child. Links can skip any number of layers. A goal with children delegates project links to the ends of those paths. Incomplete paths can be saved during planning. Empty layers remain available as drop targets. A move filters links against the resulting levels and records the placement and disconnections as one history step.

[Map dragging](../../../web/goalDrag.ts) uses the workspace circle styling. From a left handle, the outer quarters of a card select insertion gaps. Its middle and both handles select a link. A right handle can only toggle links. Eligibility uses the same graph rules in both directions. Terminal goals may link to projects anywhere farther right.

Dragging a goal’s left handle reveals a delete target. Removing an empty layer renumbers the remaining layers and project placements. Shift+Enter saves the current title and focuses a new goal below it with the same parents. A sibling created from a project starts as a goal with no parents.

[Map layout](../../../web/goalLayout.ts) traces descendants in layer order and ancestors in reverse order. Separate passes keep sibling branches and other parents of shared descendants outside the highlighted paths. Auto-layout alternates left-to-right and right-to-left passes, sorting connected cards by the average position of their neighbors. It keeps the order with the fewest estimated crossings, using shorter links to break ties. Isolated cards keep their slots. A change creates one undo step. Card stacks start centered. **Align to top** applies for the open view. The new-layer form uses the same stack layout so it stays compact beside tall columns. The SVG measures handle positions and routes long links below the intervening cards, independently of the full map height.

The starting project layer reads the actual roots of each source forest, independent of selection, focus and folds. Subtasks never appear as project endpoints. Project titles and completion come from the source. Moving a project to another browser workspace remaps its placement and links in the same write group as the task transfer, including undo and redo. Deleted or indented roots disappear from the graph. Missing references can be cleared explicitly.

The browser keeps the shared graph in `branchfold.goals.v1`. Project keys combine workspace and task IDs to distinguish copies of the same backup. The original goal array remains readable. Custom layouts store the number of layers, the starting project layer and project positions alongside that array. The graph has its own undo history for the lifetime of the open view.

The VS Code [document adapter](../../../web/goalDocument.ts) stores definitions in a standalone Markdown comment and memberships in the existing task annotation. For example, a project can support a goal while keeping its tool label.

```markdown
- [ ] Submit the application <!--branchfold:{"goalIds":["g1"],"tool":"VSCode"}-->

<!--branchfold-goals:[{"id":"g1","title":"Receive an offer","level":1,"parents":[]}]-->
```

Custom layouts add a one-based layer and zero-based row in `goalPosition` on positioned roots. The standalone comment then holds `goals`, `depth` and `home`. Opening a document resolves memberships against its current roots. Only live root links are written to Markdown. Drafts and document JSON exports carry optional `goals` and `layout` fields alongside version-1 nodes. Documents without a map keep the existing checklist format.

## Eisenhower Matrix

The [Matrix panel](../../../web/Matrix.tsx) groups rows from the current outline before folding. It reuses source row IDs for navigation. A title click opens the ancestor path and focuses the matching tree row. Panel handles use the outline’s fold, leaf click and long-press actions. Folds stay local to the panel. Only roots can start a drag. Both trees use the same metadata display, with priority badges omitted in quadrants. The panel follows the active view’s completion filters and shows each task once even when Deadlines repeats a dated child.

[Task contexts](../../../web/matrixTasks.ts) resolve the outermost priority, tags and earliest ancestor deadline before filtering. Changing or clearing a branch priority removes older assignments beneath it. Inherited rows cannot override that choice. Reordering roots changes their Matrix ranks independently of source order. Changes use the existing workspace or document history.

[Workspace views](../../../web/workspaceViews.ts) project a full quadrant from all browser workspaces or the open document. In VS Code, the picker appears beside Document while Matrix or a derived view is active. The navigator groups Deadlines and these four editable views in one picker. The full editor protects projected roots and edits the source subtrees. [Matrix tests](../../../tests/matrix.test.tsx) cover navigation, reordering, inheritance, legacy data and edits in both hosts.

## Time queue

The [queue panel](../../../web/TimeQueue.tsx) groups scheduled tasks under fixed, foldable dates. It shows six consecutive weeks starting at the chosen local date and includes scheduled days outside that window. The browser reads the active tree and saved workspaces. VS Code uses the current working tree. A scheduled branch can show its descendants for context. Only explicitly scheduled nodes have their own draggable entries.

```markdown
- [ ] Prepare a workshop <!--branchfold:{"queueDate":"2026-12-12","queueOrder":1,"deadlineDate":"2026-12-15","deadlineOrder":1,"queueTag":"Workshop","tool":"Notion"}-->
  - [ ] Check the room <!--branchfold:{"queueDate":"2026-12-10","queueOrder":2}-->
```

[Queue operations](../../../web/queue.ts) use a local calendar day in YYYY-MM-DD form and a numeric position within the day. The same fields live in task metadata in JSON. A drop normally changes only the moved entries, choosing positions between their neighbors. Missing positions default to zero. Ties use workspace order followed by outline order. Inserting into a tie or an exhausted numeric gap renumbers that day. The Queue and Deadlines views share these operations. Each reads and updates its own pair of fields, including when it renumbers a day. Removing an entry clears only its date and rank. Both views keep the branch tag.

The sidebar keeps separate date windows, scroll positions and folded dates for each view. While scheduling, the dragged task’s own `deadlineDate` appears in the header and marks the matching date row. The header stays visible when the due day is outside the window. Hovering over a later day shows a warning. Dropping changes the scheduled date only. The legacy `deadline` field remains ignored.

**Show deadlines** is a local display preference, off by default. Queue adds a due date badge to scheduled rows and lists due tasks below each day’s schedule in deadline order. A task already scheduled on that day gets just the badge. Deadline reminders link to their source tasks and have no scheduled position. The drag hint works with either setting.

The outline passes the earliest valid ancestor deadline down each branch, including ancestors above a focused subtree. A single flag shows when either the task or an ancestor has a deadline. Its tooltip and accessible description identify both dates when present. The local deadline flag preference hides the flag, shows the icon alone (default) or counts local calendar days to the earlier date. The Queue display preference remains independent.

Expanding either sidebar keeps the same list mounted, preserving scroll, folded days and expanded tasks. The full page supports reordering, rescheduling and completion. Return to the sidebar to assign dates to the outline selection.

**Queue tag** on the drag strip and **Q** in navigation mode edit one `queueTag` on the selected task. The queue collects distinct tags from root to task as it walks each source tree. Expanded rows use the same rule as independently scheduled entries. Inherited tags stay in the view, so reparenting and undo update context without writing to descendants.

Queue handles use the same [completion gestures](../../../web/NodeControl.tsx) as the outline. Space toggles completion on a focused handle. A long press previews the change wherever the task appears in the queue, including separately scheduled descendants. Release applies the change to the source tree and preserves the queue date and position. Dragging cancels the preview. Clicking the title still reveals the source.

The queue reflects edits, completion, moves and deletion from the source tree. A browser edit involving other workspaces checks the saved trees first and records a shared undo step in the active and affected workspaces. The same history safeguards apply as for workspace moves.

## Gantt chart

The [outline](../../../web/App.tsx) renders a [timeline track](../../../web/GanttChart.tsx) inside each visible task row. Both sides share row height, vertical scrolling, order and visibility. Horizontal scrolling in the time header shifts all tracks together.

A compact guide beside the tracks follows the visible tree’s levels and selected path. Each stem spans its sibling’s entire subtree. The guide uses a shared width based on visible depth so all tracks retain the same time origin. Row shading sits behind the date markers, and interval thickness reflects the row’s role in the current view. These cues use existing outline state and leave the schedule unchanged.

The [time axis](../../../web/timeline.ts) builds two header levels from the current date window, global scale, expanded periods and combined ranges. Each lower segment has a fixed display width. Marker placement and drag conversion use the same segment boundaries. A local calendar day contains 96 quarter-hour slots, including on daylight-saving transitions. View changes leave the task history untouched.

Each divider represents one time point shared by neighboring periods. A date-only start uses the opening boundary. An inclusive end or deadline uses the closing boundary. Explicit times retain their position within a compressed period.

Double-clicking an upper period changes both headers to the next coarser scale. Double-clicking a lower period changes both to the next finer scale. Both gestures anchor the timeline to the chosen period. Holding a lower period for 450 ms expands just that period. Clicking a child period folds its immediate parent. Dragging before the hold completes combines adjacent periods. Where a single click could fold or split a period and a double-click could change scale, the chart waits 300 ms before applying the single click.

The five scale pairs range from Year / Month to Hour / Quarter. The marker and headers refresh every second. The green bar uses the fractional position of local time within the lower period. The locator compares that position with the scrolled header bounds. Queue and Deadlines use a horizontal green line above today’s date because entries within each day follow manual order. Each brown bar spans the branch that owns the deadline. A focused subtree also renders the bars of ancestors above the focus. The optional descendant preview uses the filtered tree before folding and separates overlapping intervals into lanes. Both projections leave child metadata unchanged.

[Schedule edits](../../../web/gantt.ts) preview during a drag and commit once on release. Only explicit endpoints render handles. Dragging between squares starts immediately and sets both endpoints together on release. A click on a single square leaves the plan unchanged. Clicking the connecting line selects the whole interval. A drag measures the elapsed calendar time from the point grabbed and applies the same offset to both endpoints, even across mixed time scales. Arrow keys shift the selected interval or endpoint by one day, or by 15 minutes with Shift. Backspace on the line or a focused handle clears both in one history entry, while Delete clears the focused endpoint. Changing the start day uses Queue placement and ranking. Changing only the time preserves the rank. The planned end and explicit deadline are independent. If a Queue edit puts the start after the end, the track flags the conflict and keeps both values.

## Suggested tools

A task can name a tool where work may continue:

```markdown
- [ ] Review the plan <!--branchfold:{"tool":"ChatGPT"}-->
- [ ] Edit the prototype <!--branchfold:{"tool":"VS Code"}-->
```

The comment is inert metadata. It creates a labeled badge, without launching a tool or transmitting task content. Each task owns its annotation; descendants do not inherit it. Tool labels remain visible on completed tasks.

Dragging a task handle shows [drop targets](../../../web/DragActions.tsx) for the current tool list and any additional tools already assigned to that task. Dropping on a tag toggles that assignment and keeps all other tags. Drop on **New tool**, type the name and press Enter to add it to the list and assign it in one step.

In navigation mode, **T** opens the multi-select picker beside the row. Select any number of tags and choose **Apply**. Clear all selections to remove all assignments. **Create** reveals a name field. Escape returns focus to the row, and a click outside dismisses the picker. Assignment changes participate in outline undo.

Expand **Tool list** in Settings to edit the list, seeded with VSCode, Obsidian, Notion, and ChatGPT. Opening a tree or confirming an import discovers its tool names; creation adds names immediately. Names are deduplicated case-insensitively. Automatic ordering counts task assignments across the current tree, with stable ties. The list uses the same colored tags and Create entry as the picker. Click a tag to rename it; use its arrows to reorder or × to remove it from the list. Name inputs appear only during editing or creation. Manual changes preserve list order; **Rank by frequency** restores automatic ordering. List preferences persist separately per host and do not rename or remove existing task assignments. Imported assigned names can reappear in the list when their tree opens again.

One trailing annotation in the task's first paragraph is recognized, outside inline code. To assign tools, include either a nonempty string `tool` field (compatible with existing files), or a nonempty `tools` array of names, for example `<!--branchfold:{"tools":["ChatGPT","Notion"]}-->`. Export uses `tool` for one assignment and `tools` for several. Surrounding name whitespace is trimmed; comment delimiters and control characters are rejected. Unknown fields in valid annotations are retained alongside tools. Malformed, duplicate, and literal examples remain visible title content. Export escapes that literal content so subsequent imports preserve it.

A deterministic mapping of the trimmed, Unicode-normalized, case-insensitive name selects one of six macaron color families. Light and dark themes use corresponding readable foreground/background pairs. Different tools may share a palette color; the badge text identifies the tool. Long labels truncate visually and expose their full name on hover. Tool labels survive JSON backups, Markdown saves, structural edits, completion, and draft recovery.

## Editing and display

Selection, title editing, subtree focus, and dragging remain distinct. Entering a workspace or opening a document expands the first visible root and folds the rest. Imports fold fully checked branches. Initial selection prefers the first visible unfinished leaf in document order and falls back to the first visible root.

In title editing, Enter inserts a task directly below the current row and focuses its title. An expanded task with visible children receives a new first child. A leaf or folded task gets a sibling. Tab indents and Shift+Tab outdents, keeping the title in editing mode within the current view.

In navigation, Enter edits the title, B creates a sibling, C adds the first child and Alt+C adds the last child. Ctrl+Left outdents and Ctrl+Right indents the selected task, including when a row control has focus. Title editing retains native Ctrl+Left/Right text navigation. Existing IME composition guards remain active. Moves work by keyboard and drag, with cycle rejection and session undo/redo.

Leaf handle clicks toggle completion; branch clicks fold/unfold. Long-press previews subtree completion; release confirms, while movement cancels the preview and starts dragging. Checking cascades to descendants; unchecking changes only the selected task. Opening a folded branch reveals the first unchecked leaf's ancestor path, collapses preceding branches, and expands later branches in that subtree. If all leaves are checked, it shows immediate children.

Drop an outline handle on **Focus subtree** or press **F** in navigation to focus a branch. **Delete cell** promotes children in place, also available with Shift+Delete. **Delete subtree** removes all descendants with their parent. Both drops act immediately and support undo. Navigation Backspace deletes a subtree directly, while Delete requests confirmation when descendants exist. In title editing, a Backspace press that starts with text only erases text; a new press on an empty title can remove the task. Held text deletion removes three graphemes per repeat.

Expandable handles use sharp 18 × 3 px bars rotating around the handle center. **Unchecked branch bars (A) defaults off; Expanded branch bars (B) defaults on.**

| A | B | Bars |
| --- | --- | --- |
| On | On | All parents; animated horizontal below when folded, vertical right when expanded |
| On | Off | Folded parents only; vertical right, instant appearance/disappearance |
| Off | On | Checked parents only; animated |
| Off | Off | None |

The header holds undo, redo and [Settings](../../../web/SettingsPanel.tsx). The panel starts closed and groups appearance, tree display, finished work, file actions and a collapsible tool list. Choosing an import file closes the panel for preview. Dark mode and Chinese mode start off and persist separately from tasks. Chinese mode translates controls without changing task content. The shared palette explicitly styles the body to avoid inheriting VS Code's foreground color.

Rows show a handle, title and assigned tools. Narrow rows place tool labels below the title. The action strip appears away from the starting handle during an outline drag and leaves the rows in place. Queue drags stay within the queue. The footer shows the current mode and save state alongside a [shortcut reference](../../../web/ShortcutGuide.tsx).

## VS Code saves and recovery

Opening a document imports its structured tree. Edits remain in the working tree until **Save document** or Ctrl/Cmd+S. Save replaces the selected file with checklist Markdown, intentionally omitting unstructured content. VS Code retains the original document in native undo; encoding and line endings follow the document.

Clean views refresh after source edits. Dirty views retain their work and report a conflict. Reload requires a discard choice. Saves compare source/version and on-disk contents; newer edits are retained rather than overwritten. Existing unsaved source-editor changes must be resolved first. Failed saves retain the working tree.

Drafts persist in VS Code workspace state against their source snapshot. Reopening restores them, reporting a conflict if the source changed. Closing a dirty view also opens an untitled Markdown recovery document. Saving clears the draft. Exports use Save As and target a separate file.

## Implementation and checks

The [Markdown adapter](../../../web/markdown.ts), [task model](../../../web/tree.ts), [annotation helpers](../../../web/toolAnnotation.ts), and [shared editor](../../../web/App.tsx) implement the format and interactions. The [document session](../../../web/Workspace.tsx) and [host controller](../../../extension/controller.ts) govern explicit saving and conflicts.

Run `npm test` and `npm run build:extension` for automated behavior, types, and both builds. The [VS Code integration test](../../../tests/vscode.integration.cjs) checks actual webview rendering, theme switching, annotated saves, recovery, undo, and external-edit conflicts; its launch command is in [development and testing](../testing.md). Automated checks do not cover native Fcitx5 or a manual visual inspection of every layout.

## Hierarchy visuals

Directory guides highlight the route from the visible root to the selected handle. Ancestor titles optionally use the cell-selection color; selected titles receive no additional highlight. Earlier siblings on the route darken only their vertical trunk, not their handles or horizontal connectors. Upper/lower stem overlays share the highlight; horizontal arms start beyond the trunk to avoid pale one-pixel gaps. Focused views start at the visible root.

Unchecked leaves use a 1.5 px plain ring or an asymmetric leaf outline with stalk and vein in 2 px strokes. Leaf drawings defaults on. The stalk meets the directory connector with a 3 px gap, within the same 18 px icon area as other handles. Checked leaves retain the filled circle/check mark. Expandable unchecked rings use 3 px strokes. View options change session state, not tasks; animation respects reduced motion.

## Selection and subtree clipboard

Navigation supports Ctrl/Cmd-click toggles and Shift-click inclusive visible ranges from a fixed anchor. Selection IDs and the anchor participate in outline history. The active row supplies the paste destination and keyboard navigation; selected rows share the selected-cell style and `aria-selected` state. The tree advertises multiple selection. Plain navigation/editing returns to a single selection.

Copy normalizes selected nodes to non-overlapping subtree roots in document order. Native clipboard events write version-1 tree JSON plus checklist Markdown. Paste inserts copies after the active task with fresh IDs and selects the inserted roots. Text controls retain native clipboard behavior.

Cut marks subtrees with dashed outlines without persisting or changing history. A matching paste moves the current sources with stable IDs as one history step. A session token identifies the cut where custom MIME data survives; plain-text-only browsers compare the exact pending Markdown snapshot. Self/descendant destinations are rejected, retaining pending state. Escape/Undo cancel before changing history; successful outline Copy, tree edits, imports, and completed paste clear pending state. Pending cuts are not restored by undo or persisted across reloads, and pasting in another host never removes the original sources.

The [selection helpers](../../../web/selection.ts) normalize roots and ranges; [clipboard operations](../../../web/clipboard.ts) validate payloads and copy/move groups. Both hosts use the same editor; extension saves remain explicit. Inside drag attachment inserts at child index zero. Clipboard input is limited to 2 MiB. Check both custom and plain-text paste and Firefox events targeted at the document body with [native clipboard tests](../../../tests/browser_clipboard.py).
