# Using Branchfold

## Browser workspaces

Click a tab to switch workspaces. The larger, bold name marks the active workspace. Drag a tab between names to reorder it. Double-click a name to edit it, then press Enter to confirm or Escape to cancel. Choose **+** after the tabs to create an empty workspace. The browser remembers tab order and the last workspace you used.

Each workspace has its own tasks and tool list. Each time you enter a workspace, the first visible project opens and the others fold. Switching keeps your subtree focus, nested folds, display choices and undo history until reload. If the selected task is folded away, selection moves to its nearest visible ancestor. Theme, language and finished-work filters apply across workspaces. Switching cancels a pending cut, so pasting in another workspace copies the tasks and keeps the originals.

### Browse across workspaces

Choose **All** beside the workspace tabs to see every project in workspace order. Choose **Deadlines** there to see unfinished tasks with their own due dates as roots, earliest first. Tasks due on the same day follow their order in the Deadlines queue. A dated child also stays under its dated parent. Each row shows its own queue tags and those inherited from ancestors, including ancestors outside the view. You can fold each appearance independently. Editing either updates the same task.

Finishing a task hides every appearance in the **Deadlines** tree, even when your settings show finished work. Its deadline stays saved. Use **Undo** or reopen the task in its workspace or the Deadlines queue to bring it back.

Each root shows its source workspace. Rename or complete it, press **C** to add a child, or drag subtasks between roots. Moving a subtask to another workspace’s project transfers it there. **Undo** reverses both sides together.

Use a named workspace to create, move or delete roots, manage its tool list, or import and export files. The **Deadlines** button in the top toolbar opens the date queue, where you can assign or remove due dates.

### Move tasks between workspaces

**Drag a task by its left handle onto a workspace name above the tree.** Drop it to move the whole subtree to the end of that workspace as a root. To move several tasks together, select them first and drag any selected handle. Hold near either edge of the name list to scroll through more workspaces. Escape cancels the drag.

Drop on **+ New workspace** to create one using the first moved task’s title. **Open** jumps to the moved tasks. **Undo move** returns them to their original positions and leaves the new workspace available. You can also undo from either workspace during the same session. Undo newer changes in that workspace first.

Click a workspace name to switch. For a keyboard move, select tasks in navigation mode, press **M**, use Tab or Shift+Tab to reach the destination, then press **Shift+Enter**.

Use [Import and export](#import-and-export-task-trees) to share one workspace or back up all of them. Drag a tab onto **Delete workspace** and confirm to remove that workspace and its tasks permanently. With a tab focused, F2 renames, Alt+← or Alt+→ reorders, and Delete opens confirmation. You always keep at least one workspace.

In VS Code, open a separate Markdown file for each area and switch between editor tabs.

## Long-term goals

Use a root task for a deliverable project with a finish you control, such as **Submit the UCL application**. Put an outcome such as **Receive a PhD offer** in **Goals**. The browser shows one map across workspaces and labels each project with its workspace. VS Code shows the current document.

Choose **Goals** and use **+ Goal** in Level 1 for your highest priorities. Select a goal and choose **+ Level** to add a more specific goal. A new goal connects to the selected goal one level above when that parent has no project links. **Deliverable projects** is the starting layer for root tasks. You can mix goals and projects in any layer.

- **Place a card** by dragging its left circle to a gap, the top or bottom edge of a card, or an empty layer. The blue line marks the insertion point. A map move preserves the original task tree. If the move breaks a link rule, only the affected links disappear. One undo restores the position and links together.
- **Connect** by dragging either circle to the center of a darkened card or onto its handle. The right circle only changes links. Repeat the gesture to disconnect. You can also click one handle and then the target.
- **Edit** by double-clicking the title. Enter saves and Esc cancels. Renaming a project updates its source task. Use **↗** to open it in the tree and work on its subtasks. **← Task tree** returns to your previous selection.
- **Delete a goal** by dragging its left circle onto **Drop to delete goal**. This removes the goal and its links while keeping the other goals and projects. Use **×** beside an empty layer heading to remove that layer. The map keeps at least one layer.

Select a goal or project to trace its paths in both directions. Green circles, borders and lines show every ancestor and descendant. The selected card also has a shaded background. Stacks start centered on a common horizontal axis. Turn on **Align to top** to line up the first card in each layer. **Auto-layout** reorders cards within each layer to reduce crossings. It keeps every link and layer intact. Undo restores the previous order in one step.

Goals can connect across any two different layers. Drag in either direction, even between Level 1 and Level 3. The goal farther left becomes the parent. **Pursue summer research** can serve both **Improve research skills** and **Receive a PhD offer**. Only goals without lower goals can connect to projects, which must be farther right. A project can serve several goals and has only a left circle. To break a linked goal down further, disconnect its projects first.

| In the goal map | Keyboard |
| --- | --- |
| Navigate between cards | Arrow keys |
| Move within or across layers | Ctrl/Cmd + arrows |
| Start or finish a connection | Space, then navigate and press Enter |
| Edit the selected title | Enter or F2 |
| Insert a goal after the selection | B |
| Save the title and start a goal directly below it, sharing the current goal’s parents | Shift+Enter while editing |
| Add the first or last goal in the next layer | C or Alt+C in navigation |
| Change layers while editing | Tab or Shift+Tab |
| Delete a selected goal and its links | Backspace or Delete |
| Undo or redo a map edit | Ctrl/Cmd+Z or Ctrl/Cmd+Shift+Z |

Undo and redo apply to map edits while the map is open. A missing project link can be cleared, or you can restore the original root in the tree to reconnect it.

The browser saves the shared map locally. Choose **All information** with **Include goals** to back it up. In VS Code, **Save document** writes the map with the checklist. To reopen a document map, open its Markdown file through the extension. Importing a single tree copies its tasks and leaves the current map in place.

## Eisenhower Matrix

Choose **Matrix** to open four quadrants beside the task tree. Select **All**, **Deadlines** or a named workspace on the left to filter all four quadrants. In VS Code, choose **Document** or **Deadlines** for the open file.

Drag an unfinished task’s circle into a quadrant. With the keyboard, select a row, press Tab to reach a quadrant heading and press Enter. The choice applies to the whole branch, including future children. Dates and task order stay the same.

| | Urgent | Not urgent |
| --- | --- | --- |
| **Important** | Do first | Schedule |
| **Not important** | Delegate | Set aside |

To change a priority, drag the task that defines it to another quadrant. Drag it back to the source tree or select **Clear priority** to clear the whole branch. Assigning a parent replaces earlier choices on its descendants. Only **Undo** brings those choices back. If a dated task inherits its priority from a parent outside **Deadlines**, switch to **All** or its workspace to change that parent.

In the panel, click a branch handle to fold or unfold its children. Hold and release the handle to complete or reopen the branch. A leaf needs only a click. Click the title to reveal and select its row in the source tree. Drag a quadrant root to reposition its entire branch, or focus its handle and press Ctrl/Cmd+↑ or ↓. The workspace keeps its original order. The panel follows the source view’s visibility rules, so **Deadlines** still hides completed tasks.

Choose the expand icon to open a quadrant as an editable tree across workspaces. Use the usual outline controls to rename tasks, add children and rearrange subtasks. The top rows stay fixed. In VS Code the view covers the open document.

The navigator shows **All** and one other view. Open the dropdown beside **All** to choose **Deadlines**, **Do first**, **Schedule**, **Delegate** or **Set aside**. Select **All** or a workspace to return to the regular outline. Use **Matrix** to reopen the panel.

**Settings → Tree display → Priority labels** controls badges on ordinary task rows. The panel and full-page quadrant trees omit priority badges and keep tags, tools, workspace names and deadline flags. In VS Code, use **Save document** to write the changes to Markdown.

## Time queue

Choose **Queue** to see days beside the task tree, or below it on narrow screens. The browser combines all workspaces and labels each entry with its source. VS Code shows the current document. Use **Today**, the date picker or the week arrows to find a day.

A green line marks the top of today’s section in both date lists. Use the expand icon in **Queue** or **Deadlines** to give the list the whole page. You can still drag entries between dates and mark tasks complete. Choose a title to reveal the task in the tree, or press Esc or use the shrink icon to return to the sidebar.

- **Schedule** a task or branch by dragging its handle onto a date. The **+** beside a date adds the current selection. A task has one scheduled day. Its descendants keep their own dates.
- **Reorder** by dragging a queue handle to the blue line between entries. Drop on another date to move the entry to the end of that day, or between its tasks to choose a position. With a queue handle focused, Ctrl/Cmd+↑ or ↓ moves the entry within its day.
- **Complete or reopen** a leaf by clicking its handle. For a branch, hold its handle and release to confirm. Dragging cancels the preview. You can also focus any task handle in the queue and press Space. Checking a branch checks its descendants. Reopening it leaves them checked.
- **Explore** by clicking a date to fold its entries or a branch handle to show subtasks. Click a title to select the original task in its workspace.
- **Remove** an entry with **×**. Its task and descendants stay in the outline. Escape cancels a drag. Undo and Redo cover scheduling and ordering.

The outline keeps its original structure and order. Browser changes save locally. In VS Code, choose **Save document** to write the queue dates, positions and tags to Markdown.

### Deadlines

Choose **Deadlines** beside **Queue** and drag a task onto its due date. You can also select tasks and use **+** beside a date. Drag an entry to change its deadline or reorder it within a day. Use **×** to clear only the deadline. Select the active view again to close the sidebar.

Use **Queue** to plan when to work. For example, set a deadline of Friday and schedule the task for Wednesday. Moving the work to Thursday keeps the Friday deadline. Both views share completion, inherited tags and the original task.

A small flag at the right of a task row means the task or an ancestor has a deadline. Hover over the flag to see the task’s own due date and the earliest ancestor deadline, when available.

In **Settings → Tree display → Deadline flags**, choose **Hide**, **Icon only** (default) or **Icon with days left**. The count uses the earliest of those dates and your local calendar. It shows **Today** on the due day and days late afterward.

Turn on **Show deadlines** in **Queue** to see the Friday deadline beside Wednesday’s task and a flagged reminder on Friday. Unscheduled tasks also appear on their due dates. A task scheduled for its due date appears once with a **Due** flag. Click a reminder to open the task, or switch to **Deadlines** to change its due date. The switch starts off and remembers your choice locally.

While dragging a task from the outline or a scheduled entry in **Queue**, look for a flag on the due day. The header shows the exact date even when that day is offscreen. Hovering over a later day shows **After deadline**. You can still drop there. For a group drag, the flag follows the task whose handle you grabbed. Each task has its own deadline, independent of its ancestors.

### Give queued tasks context

Drag a task’s handle in the outline onto **Queue tag**, or select the task in navigation mode and press **Q**. Enter a short name and press **Enter**. Reopen the same editor to rename the tag or choose **Remove tag**.

For example, tag a project **Thesis** and its chapter **Methods**. A scheduled task named **Revise** now appears with **#Thesis #Methods** in the queue, even if neither ancestor has a date. Each task can add one tag. The queue shows distinct tags from the root through the task itself. The outline shows a tag only where you assigned it.

Moving a task updates its inherited tags automatically. Removing a date keeps the tag. Turn off **Include queue** to omit tags, scheduled dates, planned ends and queue order from a Markdown or JSON export. **Include deadlines** controls due dates and their order separately.

## Gantt chart

Choose **Gantt** beside **Queue** to open a timeline alongside the active workspace or VS Code document. Every visible task has a row, including tasks without dates. Fold, focus, move or edit tasks in the outline as usual. Choose **Gantt** again to return to the ordinary tree.

Follow the small tree beside the timeline to trace a task back to its project. Selecting an outline row highlights its path and the matching timeline row. Shaded rows mark roots and parent tasks. Roots have the thickest interval bars, branches use a medium weight and leaves use the thinnest bars. A shaded row can still be unscheduled.

### Schedule a task

Each square lines up with a divider in the lower header. **Drag from one square to another on the same row** in either direction. Releasing sets the Queue start and planned end together, replacing any previous interval. Press **Escape** to cancel or **Ctrl+Z** to undo both changes.

For a single day, drag from the divider immediately before that date to the one immediately after it. For a shorter interval, expand the day and hour first.

Once a task has a start or end, hover over its row and choose **…** to edit dates directly. Choose **Start** or **End**, enter a date and optionally a local time in 15-minute steps, then **Save**. Repeat for the other endpoint. Leave the time blank for a whole-day boundary.

- Click a circle to select one endpoint. Drag the left circle to change the Queue start or the right circle to change the planned end.
- Click the green line to select the whole interval. Drag it from anywhere along the line to move both endpoints together. The duration and deadline stay fixed.
- Press **←** or **→** to move the selection by one day. Hold **Shift** to move it by 15 minutes.
- Press **Delete** on a selected circle to clear that endpoint. Press **Backspace** on the line or either circle to clear both dates. Clearing the start removes the Queue entry. **Ctrl+Z** undoes the change.

The **green bar** tracks local time. At noon it crosses the middle of today’s cell. If it scrolls out of view, an arrow on the time axis points toward it. Click the arrow or **Today** to jump back.

A **brown bar** at the end of a due day spans the task and its visible descendants. A deadline alone adds no planning circles. Each nested deadline has its own marker. A red cap indicates that the task’s plan runs late. Change the due date in **Deadlines**.

Enable **Settings → Tree display → Descendant intervals** to see smaller lines below each ancestor’s plan. Hover over a line to identify the task. Folding a branch keeps these lines visible. The option starts off and Branchfold remembers your choice locally.

If moving a task in Queue puts its start after its planned end, choose **!** on the row to correct either date.

### Explore the timeline

The two labels beside the timeline identify the upper and lower scales. The chart starts at Week / Day. Use **Shift + wheel** to scroll horizontally. Scroll over the upper header for larger jumps. Use the date field, arrows or **Today** to move to another date.

- **Change both rows together.** Double-click an upper period or use **−** to go from Week / Day to Month / Week, then Year / Month. Double-click a lower period or use **+** for a finer scale, down to Day / Hour and Hour / Quarter. Each quarter spans 15 minutes. Changing the scale clears local expansions and combinations.
- **Explore one period.** Long-press a lower period to expand it in place. A tint and colored underline distinguish each level of expansion. For example, expand a day into hours, then an hour into quarter hours. Click any quarter hour to fold its hour, or any hour to fold its day. Other expanded periods stay open. With the keyboard, use **Enter** on a lower period to expand it and **×** beside the expanded period to fold it.
- Drag a period onto a neighboring period of the same scale in the same header to combine them. Click the combined period to separate them.

These views keep all saved dates and times intact.

## Import and export task trees

Open **Settings → Import and export**. Set **Export scope** and choose whether to include goals, queue entries and deadlines. Click **Export** beside Markdown or JSON. All three switches start on. Folded, hidden and archived tasks are included in both formats.

| Browser scope | File contents | Optional goals | Optional queue and deadlines |
| --- | --- | --- | --- |
| **Current workspace** (default) | One complete tree | Goals linked to its projects and all their ancestors. Links to other workspaces stay private. | Each list covers this workspace only |
| **All information** | One file with every workspace, its name, position and tool list, plus the active workspace | The shared map, including unlinked goals and custom layout | Each list spans all workspaces |

In VS Code, export applies to the open document. The switches affect the exported copy only. **Save document** keeps the complete document map, queue and deadlines.

### Import one tree

From an empty tree, use **Import from Markdown**. For an existing tree or JSON file, set **Import mode** to **Replace tree** or **Append roots**, click **Import** beside the format and select a file up to 2 MB. Review the preview and confirm. Undo can reverse either change.

Markdown imports copy checklist tasks and their nesting, omitting headings, notes and other unstructured content. The source file stays unchanged. To use the ancestor map in a single-workspace Markdown export, open it as a task document in VS Code. Single-tree imports in both editors leave the existing goal map in place.

### Restore all workspaces

In the browser, click **Import** beside Markdown or JSON and select an **All information** backup up to 16 MB. Check the workspace names, task counts, goals, queue entries and deadlines in the preview. **Replace all workspaces** replaces every workspace and tool list, the goal map, the queue and all deadlines, regardless of import mode. Any section omitted on export is empty after restore.

**This restore cannot be undone.** Export a full backup of your current data first. Appearance preferences stay local.

## Export a PDF

Drag a task’s circle onto **Export as PDF**. A root exports its entire project. Any other task exports that task and its descendants. The original stays in place.

For a whole workspace, open **Settings → Import and export**. Choose **Workspace** in the PDF row and click **Export**. VS Code calls this scope **Document** and opens a Save As dialog. You can also choose **Selected project** to include the root containing the active task, or **Selected subtree** to start at the active task.

**Check the scope before sharing.** The PDF includes folded, hidden and archived items within that scope. It shows completion marks, tools, scheduled dates and a count of completed items. The PDF omits deadlines, the queue view and the goal map. Use Markdown or JSON to import the tree again.

## Edit a project document in VS Code

Build and launch the development host from the repository root:

```sh
npm run build:extension
code --extensionDevelopmentPath="$PWD/extension" "$PWD"
```

Run **Branchfold: Open Markdown Task Document** in the Command Palette and choose a file. The extension uses the same task UI and editing gestures as the web app. Edits stay in its working tree until **Save document** or Ctrl/Cmd+S. Saving replaces the file with its structured checklist and goal map. Headings, notes, and other unstructured content are omitted. **Open source** shows the attached document, where editor undo can restore the previous content after a save.

External changes refresh a clean view automatically. If you have unsaved tree edits, the extension keeps them and shows a conflict. Review the source, export your local tree, or choose **Reload source** and confirm discarding local edits. Resolve existing unsaved source-editor changes before saving from Branchfold. Closing a view with unsaved edits opens an untitled recovery document containing those tasks. A recovery draft is also kept in VS Code workspace state until saved or explicitly discarded.

The [shared editor reference](shared-editor.md) describes the conversion format and save behavior.

## Work with a task tree

Click a row background to select a task, or click its title to edit. The footer shows your mode. Open **Shortcuts** for the key reference.

Click the left handle to expand a branch or check a leaf. Hold it for half a second to preview completion, then release to apply it. Checking a task checks its descendants. Reopening it leaves its descendants checked.

**Drag the handle** to move the subtree. An insertion line marks a gap between tasks. A highlighted task accepts the subtree as its first child. Moving after a hold cancels the completion preview and starts dragging. Press Escape to cancel a drag.

A strip appears while you drag. Drop the task on one of these targets to act on it directly.

| Target | Result |
| --- | --- |
| Tool tag | **+** assigns the tool and **−** removes it. Hold near either end of the tag list to scroll. |
| New tool | Type a name and press Enter to create and assign it. |
| Focus subtree | Show this branch. Use the breadcrumbs or Escape to go back. |
| Export as PDF | Download the dragged branch or choose a PDF destination in VS Code. |
| Archive / Unarchive | Remove a project from Goals or restore it with its links. |
| Hide / Unhide | Mark a checked subtask for hiding or clear the mark. |
| Delete cell | Remove this task and promote its children in place. |
| Delete subtree | Remove this task and its descendants. The target appears only for branches. |

Both delete targets act on release. **Undo** restores the removed tasks. If a move takes a task outside the current view, **Go to moved node** reveals it.

### Archive projects and hide subtasks

Drag a project’s handle onto **Archive**. A project with no subtasks can be archived whether checked or unchecked, and keeps its checkbox state. Projects with subtasks must be checked first.

**Hide** is available only for checked subtasks. Hiding a row hides its whole branch in the outline. The tasks keep their order, details and queue dates. Archived projects stay out of **Goals** even when visible in the outline.

In **Settings → Finished work**, choose separate filters for **Finished projects** and **Finished subtasks**.

| Filter | What you see in the outline |
| --- | --- |
| Show all | All items, with labels on archived projects and hidden subtasks |
| Hide archived only / Hide marked only (default) | All items except those manually archived or hidden |
| Hide all | Unfinished projects outside the archive, or unfinished subtasks |

To restore an item, choose **Show all**, then drag its handle to **Unarchive** or **Unhide**. Pressing **H** in navigation mode toggles the same mark. Reopening an item clears its mark. **Undo** reverses the change. Filters leave saved tasks and exports intact.

### Appearance and language

Open **Settings** in the upper right for **Dark mode**, **Chinese / 中文**, tree display options and file actions. Expand **Tool list** to add, rename or reorder tools. Escape or a click outside closes the panel. Dark mode and Chinese mode start off and remember your choices in local storage. Task titles remain unchanged when switching languages. Directory guides, Ancestor titles, Leaf drawings, and Expanded branch bars start enabled; Unchecked branch bars starts disabled.

Opening a VS Code document follows the same first-project rule as entering a workspace. Confirming an import folds fully checked branches.

### Keyboard shortcuts

| Context | Keys | Action |
| --- | --- | --- |
| Navigation | Enter or F2 | Edit selected title |
| Navigation | B | Create the next sibling |
| Navigation | C / Alt+C | Create the first / last child |
| Navigation | ↑ / ↓ | Select previous / next visible task |
| Navigation | ← / → | Collapse or select parent / expand or select first child |
| Navigation | Ctrl + ↑ / ↓ | Move subtree among siblings |
| Navigation | Ctrl + ← / → | Outdent / indent selected subtree |
| Navigation | Space | Toggle completion |
| Navigation | T | Open the tool picker for multiple assignments |
| Navigation | Q | Add, edit or remove a queue tag |
| Navigation | F | Focus the selected subtree |
| Navigation | H | Archive or restore a finished project, hide or unhide a finished subtask |
| Navigation | Shift+Delete | Delete only the selected cell and promote its children |
| Navigation | Backspace | Delete selected task and subtree immediately; Undo restores them |
| Navigation | Delete | Delete, with confirmation for descendants |
| Navigation | Ctrl/Cmd + C / X / V | Copy selection / prepare cut / paste after active task |
| Navigation | Ctrl/Cmd + Z / Shift + Ctrl/Cmd + Z | Undo / redo |
| Editing | Enter | Insert a task directly below the current row |
| Editing | Tab / Shift+Tab | Indent / outdent |
| Editing | Escape | Finish editing and select the task |
| Subtree navigation | Escape | Return to the parent view |

While editing, **Enter** starts a task on the next visible line. Under an expanded task, it becomes the first child. Under a leaf or folded task, it stays at the same level.

To add a sibling after an expanded branch, edit the last visible task in that branch and press **Enter**. Press **Shift+Tab** once per level until the new task lines up with the parent. In navigation mode, **B** on the parent creates that sibling directly.

While editing, Backspace erases one character per tap or three per held repeat. A press starting with text protects the cell from deletion. Release and press again on an empty title to delete it; holding then deletes upward. Empty parents require confirmation.

Title fields retain native text undo. Composition-confirming keys are guarded for IME input. Press Escape to leave title editing before using Tab to reach other controls.

### View options

**Directory guides** switches indentation guides to directory-style connectors. Selecting a task darkens the path and handles back to the visible root; **Ancestor titles** toggles highlighting of the ancestor text. **Leaf drawings** replaces plain leaf rings with outlined leaves. Checked tasks keep the circle and check mark. All three options start enabled. View options and subtree focus last for the session.

## Saving and recovery

The browser saves each workspace in localStorage. Use the same browser profile and URL to return to your workspaces, and keep one editing tab open at a time. Clearing site data removes all local workspaces and the shared map. Keep an [All information backup](#restore-all-workspaces) outside the browser.

Version 1 JSON backups still open as single trees. Undo restores a replaced or deleted tree during the session. Outline history holds up to 100 changes, groups continuous title edits, and resets on reload.

If saved data cannot be read, the app preserves it and pauses editing. If saving fails, edits remain in memory and the app prompts you to export them. Task content stays local.

The VS Code extension keeps its working tree separate from browser storage and saves only on request. Project-relative artifact navigation remains planned work.

## Multi-selection and clipboard

In navigation mode, **Ctrl-click** (Cmd-click on macOS) toggles individual cells. **Shift-click** selects the inclusive range of visible rows from the original anchor to the clicked row, in either direction. A plain click or navigation command starts a single selection. Modifier-clicks on titles and controls select without editing or activating them.

Ctrl/Cmd+C copies the selected subtrees in document order. A selected descendant is included only once through its selected ancestor. Ctrl/Cmd+V inserts after the active task, selects the pasted roots, and preserves their nesting, tools, and completion. Copies receive fresh IDs. In an empty outline, focus **Add root task** and paste. Pasting after a focused view root reveals its parent view.

Ctrl/Cmd+X starts a **pending cut**: dashed outlines mark the source subtrees, which stay in place and remain saved. Select a destination outside those subtrees, then paste to move them together. The move preserves IDs and is one undoable operation. Escape, Undo, or copying another outline selection cancels the pending cut. Editing the tree also cancels it; selecting a destination does not.

Pending cuts belong to the current editor session. Pasting into another application or another Branchfold window copies the clipboard content; it cannot delete the source in this window. The source remains marked until cancelled. Repeated pastes after a completed move create copies. When a browser supplies only plain text, matching the pending Markdown identifies the move; cancel the pending cut first if you want that same text pasted as a copy.

Text fields retain native text clipboard and undo. Clipboard Markdown also works with other editors; external checklist Markdown can be pasted up to 2 MB. The action strip and moves within a tree operate on the dragged task. Copy, cut, and dragging to a workspace use the selection. Dropping A inside B makes A the **first child** of B.
