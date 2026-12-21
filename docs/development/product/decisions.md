# Product direction and decisions

Branchfold supports progressive task decomposition. Tasks may be actions, objectives, questions, or investigations. Trees evolve as users learn, without exhaustive planning or a rigid execution order.

## Current choices

- **Project-owned Markdown is the direction.** Ordinary checklists and portable links are the foundation. The current editor imports checklist tasks; extension Save converts the working tree back to Markdown. Mixed-content source preservation is future work, not current Save behavior.
- **One editor, two hosts.** Browser imports are independent copies with local storage/export. VS Code owns document access, explicit saves, external-edit detection, and recovery.
- **Revision is central.** Creation, rename, movement, focus, and undo are core. Selection, text editing, focused view, and dragging are independent states.
- **Completion is explicit.** Checking cascades to descendants; unchecking changes only that task. Child completion does not automatically complete parents or estimate progress.
- **Goals explain why projects matter.** A [long-term goal](../../user/guide/planning.md#long-term-goals) can depend on several deliverable projects, and a project can support several goals. The map links to tree roots. Work and completion stay in the task tree.
- **Tools are labels.** Optional Markdown comments name tools without launching applications or transmitting tasks. See the [format reference](../../user/reference/markdown-storage.md).
- **Compatibility matters.** Version-1 JSON backups remain supported. Retain unreadable saved data. Preview imports before applying them. Single-tree imports support undo. Restoring all workspaces replaces browser data permanently.

## Constraints for changes

These decisions reflect the [development milestones](../../../BRANCHES.md) and replace earlier experiments in the archive.

- **Recovery before replacement.** Opening a document leaves it intact. Require an explicit save and reject stale writes. Exercise clean refresh, dirty conflicts, failed saves and recovery against an external edit. Keep a full browser restore distinct from importing tasks into one tree.
- **One task, multiple views.** Editing any occurrence updates the source. Preserve workspace identity even when local task IDs collide. A dated child can appear both as a root and under its dated parent. Aggregate roots stay fixed. Reordering a queue or quadrant preserves sibling order in the source.
- **Visibility and membership are separate.** Keep archived project links recoverable while excluding those projects from Goals. A childless root may be archived unchecked. Restrict hiding to finished subtasks. Allow goal links across skipped levels while retaining forward direction and terminal goal links to projects.
- **Priority belongs to a branch.** Assigning an ancestor supersedes nested assignments. Clearing it removes the classifications throughout that subtree. Verify undo restores the previous choices. The panel follows the selected source. Opening a quadrant gives an editable projection across the host.
- **Time views extend the outline.** Each visible task gets one Gantt row, including undated tasks. Queue supplies the start. Planned end and deadline remain independent. Never invent endpoints from a deadline. Check divider placement and ancestor deadline spans through nested folds, local expansion, mixed scales and combined periods. Changing display scale leaves stored dates untouched.

## Interpretation of earlier requests

The [December timeline notes](../../archive/Dec17_requriements.md) proposed holding a divider to begin drawing. The later [timeline milestone](../../../BRANCHES.md) and [chart implementation](../../../web/GanttChart.tsx) use direct dragging. Long-press expands a lower-axis period. The [earlier brief](../../archive/Dec16_requirements.md) also asked to replace a square at a deadline. The renderer draws deadline bars separately and suppresses dots beneath intervals and handles. Check whether overlapping dots remain visible in both themes before deciding if a separate suppression rule is needed.

## Next questions

Evaluate ordinary Markdown task-to-file links and compare the complete workflow with editing Markdown directly. Test portable paths and useful navigation before expanding the artifact model.

Permanent Markdown task IDs, a standalone reader, an overview across project files, and richer verification metadata remain hypotheses. Revisit them when usage demonstrates a need. Accounts, sync, and a backend are not required for the current workflow.

Historical reviews remain in the [archive](../../archive/README.md); the [task tree](../../../BRANCHES.md) identifies unfinished work.
