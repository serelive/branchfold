# Feature index

Status describes this checkout. **Implemented** means a working path exists in source. **Experimental** identifies prototypes still being evaluated. **Planned** identifies work outside the current editor. Evidence links show where to inspect behavior and coverage. They do not certify a test run or the deployed version.

See [product constraints](product/decisions.md#constraints-for-changes) for intent, [the editor reference](architecture/shared-editor.md) for implementation and [the task tree](../../BRANCHES.md) for pending checks.

| Capability and help | Status and scope | Contract or question | Evidence |
| --- | --- | --- | --- |
| [Outline and clipboard](../user/guide/editing.md) | Implemented · both | Keep focus separate from selection. Commit a cut on paste. | [Tree](../../tests/tree.test.ts), [clipboard](../../tests/clipboardUI.test.tsx) |
| [Checklist and JSON transfer](../user/guide/files.md) | Implemented · both, full restore in browser | Preserve version 1 single trees and version 2 workspace boundaries. | [Markdown](../../tests/markdown.test.ts), [restore](../../tests/backup.test.ts) |
| [Automatic backups](../user/guide/files.md#automatic-backups) | Implemented · VS Code and browsers with directory access | Preserve the original Markdown before replacement. Save all workspaces only to a user-selected folder. | [Backup contracts](architecture/shared-editor.md#automatic-backups) |
| [File saving and recovery](../user/guide/files.md#edit-a-project-document-in-vs-code) | Implemented · VS Code development host | Explicit conversion, conflict protection and draft recovery. | [Controller](../../extension/controller.ts), [integration](../../tests/vscode.integration.cjs) |
| [Workspace tabs and views](../user/guide/workspaces.md) | Implemented · browser tabs, document views in VS Code | Resolve projected rows to their source. Undo transfers across both trees. | [Transfers](../../tests/workspaces.test.tsx), [views](../../tests/workspaceViews.test.tsx) |
| [PDF](../user/guide/files.md#export-a-pdf) | Implemented · both | Include the entire selected scope, even hidden tasks. | [Export](../../tests/pdfUI.test.tsx) |
| [Archive and hide](../user/guide/editing.md#archive-projects-and-hide-subtasks) | Implemented · both | Preserve project links and separate visibility filters. | [Filters](../../tests/outlineOperations.test.ts), [links](../../tests/goals.test.tsx) |
| [Goals](../user/guide/planning.md#long-term-goals) | Implemented · shared browser map or document | Only project roots can be endpoints. | [Graph](../../web/goals.ts) |
| [Eisenhower Matrix](../user/guide/planning.md#eisenhower-matrix) | Experimental · both | Does the picker and root ordering work well on touch screens? | [Panel](../../tests/matrix.test.tsx) |
| [Queue, tags and deadlines](../user/guide/schedule.md) | Implemented · shared in browser or per document | Inherit context while keeping schedules and due dates independent. | [Dates](../../tests/queue.test.tsx) |
| [Gantt](../user/guide/schedule.md#gantt-chart) | Experimental · both | Share visible rows and map local time onto variable-width periods. | [Axis](../../tests/timeline.test.ts), [intervals](../../web/gantt.ts) |
| Project file navigation | Planned | Which ordinary Markdown links improve real project work? | [Direction](product/decisions.md#next-questions) |
