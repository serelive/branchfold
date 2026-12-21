# Connect goals and set priorities

[Branchfold help](../index.md)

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

In the browser, the navigator shows **All** and one other view. Open the dropdown beside **All** to choose **Deadlines**, **Do first**, **Schedule**, **Delegate** or **Set aside**. Select **All** or a workspace to return to the regular outline. Use **Matrix** to reopen the panel. In VS Code, open **Matrix** to reveal the same picker beside **Document**. Choose **Document** to return to the original tree.

**Settings → Tree display → Priority labels** controls badges on ordinary task rows. The panel and full-page quadrant trees omit priority badges and keep tags, tools, workspace names and deadline flags. In VS Code, use **Save document** to write the changes to Markdown.
