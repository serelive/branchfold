# Schedule work and track deadlines

[Branchfold help](../index.md)

## Time queue

Choose **Queue** to see days beside the task tree, or below it on narrow screens. The browser combines all workspaces and labels each entry with its source. VS Code shows the current document. Use **Today**, the date picker or the week arrows to find a day.

A green line marks the top of today’s section in both date lists. Use the expand icon in **Queue** or **Deadlines** to give the list the whole page. You can still drag entries between dates and mark tasks complete. Choose a title to reveal the task in the tree, or press Esc or use the shrink icon to return to the sidebar.

- **Schedule** a task or branch by dragging its handle onto a date. The **+** beside a date adds the current selection. A task has one scheduled day. Its descendants keep their own dates.
- **Reorder** by dragging a queue handle to the blue line between entries. Drop on another date to move the entry to the end of that day, or between its tasks to choose a position. With a queue handle focused, Ctrl/Cmd+↑ or ↓ moves the entry within its day.
- **Complete or reopen** a leaf by clicking its handle. For a branch, hold its handle and release to confirm. Dragging cancels the preview. You can also focus any task handle in the queue and press Space. Checking a branch checks its descendants. Reopening it leaves them checked.
- **Explore** by clicking a date to fold its entries or a branch handle to show subtasks. Click a title to select the original task in its workspace.
- **Remove** an entry with **×**. Its task and descendants stay in the outline. Escape cancels a drag. Undo and Redo cover scheduling and ordering.

The outline keeps its original structure and order. Browser changes save locally. In VS Code, clicking an entry title returns to **Document** and reveals the task, even from a filtered view. Choose **Save document** to write the queue dates, positions and tags to Markdown.

### Deadlines

The [Deadlines tree](workspaces.md#browse-across-workspaces) lists unfinished work. Use the date queue to assign due dates.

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
