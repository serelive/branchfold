# How Branchfold stores a plan in Markdown

Branchfold writes each task once, as a checklist item. The checkbox records completion, indentation records parentage, and line order sets sibling order. A trailing HTML comment holds optional task data. A separate comment defines long-term goals.

For a portable browser backup, select **All information** and keep goals, queue and deadlines enabled. [Import and export instructions](user-guide.md#import-and-export-task-trees) cover Markdown and JSON.

## What travels with the file

| Action | Tasks, tool labels, priorities, dates and visibility marks | Goal map |
| --- | --- | --- |
| Browser **Current workspace** export | Active tree, optional queue and deadlines | Optional ancestor goals and links within this tree |
| Browser **All information** export | All trees and tool lists, optional queue and deadlines | Optional shared map and layout |
| Browser restore of **All information** | Replaces all workspaces, queue entries and deadlines | Replaces the shared map |
| VS Code **Save document** | Entire document tree | Includes document goals, connections and layout |
| VS Code export | Document tree, optional queue and deadlines | Optional document map |
| Single-tree **Import** in either editor | Appends or replaces tasks | Leaves the current map in place |
| VS Code **Branchfold: Open Markdown Task Document** | Loads the file’s tree | Rebuilds the map from the file |

Opening a file leaves its contents untouched. **Save document** replaces it with the structured checklist and goal map. Headings, separate notes and other unstructured content are omitted. Use **Export** to write a separate copy if you need the original text.

## A complete example

```markdown
- [ ] Submit proposal <!--branchfold:{"goalIds":["g2"],"queueTag":"Proposal","tools":["VSCode","Obsidian"]}-->
  - [x] Collect references <!--branchfold:{"hidden":true}-->
  - [ ] Draft abstract <!--branchfold:{"queueDate":"2026-12-18","queueTime":"09:15","queueOrder":2,"plannedEndDate":"2026-12-20","plannedEndTime":"16:30","deadlineDate":"2026-12-21","deadlineOrder":1}-->
- [x] Run pilot <!--branchfold:{"archived":true,"goalIds":["g2"],"tool":"VSCode"}-->

<!--branchfold-goals:[{"id":"g1","title":"Improve research skills","level":1,"parents":[]},{"id":"g2","title":"Gain field experience","level":2,"parents":["g1"]}]-->
```

Both projects support **Gain field experience**, which in turn supports **Improve research skills**. **Run pilot** retains its link while archived. Restoring it brings the project back into the map. **Draft abstract** appears in the queue on December 18 at 09:15 with the inherited **#Proposal** tag. Its planned end is December 20 at 16:30 and its deadline is December 21.

## How to read a task line

An ordinary task needs only `- [ ] Title` or `- [x] Title`. Branchfold writes two spaces per nesting level. When editing by hand, put all optional fields in **one** `<!--branchfold:{...}-->` comment at the end of the title. Use valid JSON with double-quoted keys.

| Field | Meaning |
| --- | --- |
| `tool` or `tools` | One label as a string or several as an array of strings. Use one form per task. |
| `urgent`, `important` | Two booleans on the task that sets the branch priority. Both `false` means **Set aside**. Omit both for an unassigned or inheriting task. |
| `matrixOrder` | Optional numeric position among quadrant roots, lowest first. Missing ranks count as zero. Ties follow the source view. Reordering leaves the checklist in place. |
| `queueTag` | A label shown in the queue on this task and its descendants. Only the task that defines it stores the label. |
| `queueDate` | Local calendar date in `YYYY-MM-DD` form. Each dated task has its own queue entry. |
| `queueTime` | Optional local start time on `queueDate`, in 24-hour `HH:mm` form. |
| `queueOrder` | Numeric rank within the date, smallest first. Fractional values allow inserting between entries. |
| `plannedEndDate` | Optional inclusive Gantt end in `YYYY-MM-DD` form. The start is `queueDate`. A date without a time includes the whole final day. |
| `plannedEndTime` | Optional local end time on `plannedEndDate`, in 24-hour `HH:mm` form. |
| `deadlineDate` | Local due date in `YYYY-MM-DD` form. A task can have a deadline without a scheduled day. |
| `deadlineOrder` | Numeric rank among tasks due on that date, independent of queue order. |
| `archived: true` | Manually archived root project. A project without subtasks can stay unchecked. Excluded from Goals even when the outline shows all projects. |
| `hidden: true` | Manually hidden, completed subtask. Its descendants stay attached. |
| `goalIds` | Array of goal IDs supported by this root project. A project can support multiple goals. |
| `goalPosition` | Optional root card position as `[layer, row]`. Layers start at 1 and rows start at 0. |

**Matrix.** For example, `<!--branchfold:{"urgent":false,"important":true}-->` puts the branch in **Schedule**. Descendants inherit the outermost assignment. Clearing it removes all classifications in that branch. Completion preserves the choice. Branchfold still reads the prototype’s `matrix` values (`do`, `schedule`, `delegate`, `aside`) and writes the two booleans when you reclassify a branch.

**Queue.** Branchfold groups dated tasks at display time. Empty day headings and descendants shown for context take no extra lines in the file. A missing rank counts as zero. Ties follow workspace order, then outline order. Unscheduling clears the start date, start time and rank while keeping the tag and planned end. Checking a queued item updates its original checkbox.

**Gantt times.** Use minutes `00`, `15`, `30` or `45`. Each time belongs to its date and clears with it. When drawing a plan, the divider between December 18 and 19 means the end of December 18 for a right endpoint or the start of December 19 for a left endpoint. **Include queue** exports both endpoints and their times in Markdown and JSON. **Include deadlines** controls the separate date-only deadline.

**Visibility.** Archiving or hiding keeps the branch in place, including any scheduled entries. Reopening the item in Branchfold clears its mark. The two **Finished work** filters are local preferences. Choosing **Hide all** leaves the saved marks unchanged.

## How the goal map is reconstructed

The standalone `<!--branchfold-goals:...-->` comment belongs at the top level, separated from the checklist by a blank line. In the example it contains an array of goals. Each has a unique string `id`, a `title`, a one-based `level` and a `parents` array of IDs. Array order sets the order of goals within each level. Parents can be in any earlier level. Only goals without child goals can link to projects, and those projects must be farther right.

Markdown imports generate fresh task IDs. A project carries its own `goalIds` on the root line, so renaming or reordering that line preserves its links. Indenting it under another task makes it a subtask. On reopening, Branchfold drops that line’s project links and map position.

For a custom layout, the standalone comment contains an object. Here the map has four layers (`depth`), new projects start in layer 4 (`home`), and **Run pilot** occupies the first row of layer 3.

```markdown
- [ ] Run pilot <!--branchfold:{"goalIds":["g1"],"goalPosition":[3,0]}-->

<!--branchfold-goals:{"goals":[{"id":"g1","title":"Improve research skills","level":1,"parents":[]}],"depth":4,"home":4}-->
```

## Browser workspace backups

An **All information** Markdown file starts with a `<!--branchfold-workspaces:...-->` comment. It records version 2, the active workspace, each workspace’s ID, name, tool list and task counts, plus the goal count and whether a custom layout exists. Each workspace has a level-two heading and its own checklist. One goal block serves the entire file. The reader checks headings and counts against the header, then rebuilds project links using the new task IDs. Keep the sections and header together when transferring a backup.

Version 2 JSON stores an ordered `workspaces` array with a `nodes` tree and `catalog` per workspace. Shared `goals` and `layout` refer to projects by the serialized pair of workspace ID and root ID. This keeps projects distinct when two workspaces came from the same tree. Version 1 JSON remains the format for a single tree.

## Editing and backup checks

- Keep the goal definitions and project annotations together. Duplicate goal blocks, unknown goal references in a map or invalid layer relationships can prevent the document from loading.
- Malformed or repeated task comments can become literal title text. Branchfold preserves other keys in a valid task annotation, except the retired `deadline` field. Use `queueDate` for scheduling and `deadlineDate` for deadlines.
- HTML comments are visible in the raw file and Git history. Anyone with the file can read archived tasks and goal titles.
- Display preferences, folds, selection and undo history stay outside backups. The browser stores the shared map under `branchfold.goals.v1`.

The [Markdown adapter](../web/markdown.ts) reads and writes task lines. The [goal document adapter](../web/goalDocument.ts) joins projects to the [goal graph](../web/goals.ts). The [queue](../web/queue.ts) and [outline filters](../web/outlineOperations.ts) derive their views from the same tasks.
