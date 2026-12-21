# Edit and organize tasks

[Branchfold help](../index.md)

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

## Multi-selection and clipboard

In navigation mode, **Ctrl-click** (Cmd-click on macOS) toggles individual cells. **Shift-click** selects the inclusive range of visible rows from the original anchor to the clicked row, in either direction. A plain click or navigation command starts a single selection. Modifier-clicks on titles and controls select without editing or activating them.

Ctrl/Cmd+C copies the selected subtrees in document order. A selected descendant is included only once through its selected ancestor. Ctrl/Cmd+V inserts after the active task, selects the pasted roots, and preserves their nesting, tools, and completion. Copies receive fresh IDs. In an empty outline, focus **Add root task** and paste. Pasting after a focused view root reveals its parent view.

Ctrl/Cmd+X starts a **pending cut**: dashed outlines mark the source subtrees, which stay in place and remain saved. Select a destination outside those subtrees, then paste to move them together. The move preserves IDs and is one undoable operation. Escape, Undo, or copying another outline selection cancels the pending cut. Editing the tree also cancels it; selecting a destination does not.

Pending cuts belong to the current editor session. Pasting into another application or another Branchfold window copies the clipboard content; it cannot delete the source in this window. The source remains marked until cancelled. Repeated pastes after a completed move create copies. When a browser supplies only plain text, matching the pending Markdown identifies the move; cancel the pending cut first if you want that same text pasted as a copy.

Text fields retain native text clipboard and undo. Clipboard Markdown also works with other editors; external checklist Markdown can be pasted up to 2 MB. The action strip and moves within a tree operate on the dragged task. Copy, cut, and dragging to a workspace use the selection. Dropping A inside B makes A the **first child** of B.
