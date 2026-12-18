# [Task] Gantt Chart and Workspace Refinement

## 1. Design Intent

The Gantt Chart should not be treated as an independent scheduling tool or a separate page containing another representation of the user's tasks.

Instead, it should be an enhanced view of the existing Workspace task tree, extending its hierarchical organization into the temporal dimension.

The design should follow the existing visual and interaction language of Branchfold, particularly its task hierarchy, circular handles, indentation guides, expand/collapse behavior, and drag-and-drop interactions.

Before implementation, inspect the existing components, state models, and interaction patterns. Reuse them wherever appropriate rather than introducing parallel implementations.

## 2. Integrate the Gantt Chart into the Workspace

### 2.1. View Switching

Replace the independent Gantt Chart page with an integrated view within the Workspace.

When the user activates the Gantt view by clicking its corresponding button:

- The existing task tree moves to the left side of the Workspace.
- The Gantt timeline appears on the right.
- The two regions share a common vertical row structure.
- When the user exits the Gantt view, the Workspace returns to its ordinary task tree layout.

Conceptually, the Gantt view extends the existing task tree horizontally rather than replacing it with another task representation.

### 2.2. Task-to-Row Correspondence

Maintain a strict one-to-one correspondence between visible task nodes and Gantt rows.

- Every visible task occupies exactly one row, including parent tasks, leaf tasks, and tasks without deadlines or scheduled time intervals.
- The order of Gantt rows must follow the order of tasks in the tree.
- Task titles, indentation levels, and hierarchical relationships remain visible in the left-hand region.
- Vertically scrolling either region should keep the two regions aligned.
- Changes to task order, hierarchy, or visibility should be reflected immediately in the Gantt region.

Do not filter tasks out of the Gantt view merely because they have no temporal information.

### 2.3. Synchronized Tree Expansion and Collapse

The task tree remains the primary controller of hierarchical visibility.

When the user expands or collapses a subtree on the left, the corresponding Gantt rows should appear or disappear accordingly.

The two regions should derive their visible row structure from the same underlying task tree and expansion state. Avoid maintaining an independent hierarchy or expansion state for the Gantt Chart.

## 3. Hierarchical and Locally Expandable Time Axis

### 3.1. Core Concept

Apply Branchfold's hierarchical expand/collapse model to the time dimension.

Instead of relying exclusively on conventional global timeline zooming, introduce a hierarchical timeline that supports both:

- Local temporal refinement: inspecting a specific time period at a finer resolution.
- Global temporal coarsening: switching the entire timeline to a higher-level time scale.

The user should be able to inspect a particular period in detail without unnecessarily expanding the surrounding periods.

### 3.2. Dual-Level Time Header

The timeline should contain two vertically stacked time headers:

- Upper header: the higher-level time scale.
- Lower header: the immediately finer time scale.

For example:

- Upper header: Week.
- Lower header: Day.

Each week acts as a parent time period containing seven day-level children.

Each displayed time period should have a circular handle consistent with the handles already used in the Workspace task tree.

The two headers establish the current global time scales of the Gantt view. Local expansion may introduce finer temporal subdivisions without changing these global scales.

### 3.3. Local Expansion

Allow the user to expand an individual time period into its immediate subdivisions.

For example, suppose the current global time scales are Week and Day. Expanding a particular day should replace that day's ordinary timeline segment with its 24 hourly subdivisions.

Before expansion:

    ... | Day 1 | Day 2 | Day 3 | Day 4 | Day 5 | ...

After expanding Day 3:

    ... | Day 1 | Day 2 | Hour 00 | Hour 01 | ... | Hour 23 | Day 4 | Day 5 | ...

The surrounding days remain at their original resolution.

Further local expansion should also be possible. For example, long-pressing an hour should allow it to expand into four quarter-hour subdivisions rather than 60 individual minutes:

    ... | Hour 08 | 09:00 | 09:15 | 09:30 | 09:45 | Hour 10 | ...

Important behavioral requirements:

- Local expansion must not change the global Week–Day header configuration.
- Multiple time periods may be expanded independently.
- Local expansions may be nested.
- An expanded period should be collapsible back into its original representation.
- The time periods must remain chronologically ordered.
- Existing task intervals and deadline markers must remain correctly aligned with their underlying temporal values after expansion or collapse.

### 3.4. Global Coarsening

Collapsing a time period in the upper header should have a different effect from collapsing an individually expanded period in the lower timeline.

For example, when the current global time scales are Week and Day, collapsing a week in the upper header should trigger a global transition to the next coarser pair of time scales.

Conceptually:

    Week / Day
        ↓ Global coarsening
    Month / Week

During this transition:

- All locally expanded time periods are collapsed.
- The upper and lower headers both move to the next coarser time scale.
- The timeline is reconstructed at the new global resolution.
- Existing task dates, scheduled intervals, and deadlines remain unchanged.

This operation changes only the temporal representation, not the underlying scheduling data.

The inverse operation should allow the user to return to a finer global resolution.

### 3.5. Combining Time Periods

Allow users to combine adjacent time periods of the same temporal scale through drag-and-drop.

For example:

    | Monday | Tuesday | Wednesday | Thursday | Friday |

Dragging one adjacent period onto another may produce:

    | Monday | Tuesday–Wednesday | Thursday | Friday |

The combined period should behave as a single visual time segment representing the union of its constituent periods.

Requirements:

- Only compatible time periods at the same temporal scale may be combined.
- The combined segment must represent a continuous temporal interval.
- Combining periods must not change the global time scales.
- Combining periods must not modify the actual dates or durations of tasks.
- The original subdivisions should remain recoverable through an expansion or separation operation.

Treat this as a transformation of the timeline representation rather than a modification of the underlying calendar.

### 3.6. Horizontal Navigation

Support horizontal timeline navigation using Shift + mouse wheel.

When Shift is held:

- Scrolling the mouse wheel moves the timeline viewport horizontally.
- Scrolling while hovering over the upper time header should move the viewport at a faster rate.
- Scrolling while hovering over the lower time header should provide finer horizontal navigation.

The scrolling speed should reflect the temporal granularity of the region under the pointer.

This should allow users to navigate large temporal distances quickly while retaining precise control when inspecting detailed periods.

## 4. Gantt Chart Visual Refinement

### 4.1. Unify the Visual Language

Reuse the visual primitives already established in the Workspace.

In particular:

| Current Gantt element | Proposed representation |
|---|---|
| Small vertical endpoint bars | Circular drag handles used in the task tree |
| Thick horizontal green interval bar | Bold green indentation guide line |
| Deadline bar | Visual style of the indicator for collapsed, completed subtrees |
| Conventional background grid | Discrete temporal reference markers |

The goal is to make the Gantt view feel like a natural extension of Branchfold rather than a conventional Gantt component embedded in a different application.

### 4.2. Task Interval Representation

Represent a task's scheduled interval using:

- A circular handle at its starting point.
- A circular handle at its ending point.
- A bold green line connecting the two handles.

Conceptually:

    ○━━━━━━━━━━━━○

The handles and connecting line should reuse the corresponding visual styles from the existing task tree wherever possible.

Preserve the existing interval editing behavior unless a change is necessary for the integrated view.

### 4.3. Replace the Conventional Grid

Remove the conventional continuous grid lines from the Gantt Chart.

Instead, use small green squares as discrete temporal reference markers.

Their positions should satisfy the following conditions:

- Horizontally, each marker is centered between two adjacent temporal boundaries.
- Vertically, each marker is aligned with the center of its corresponding task row.
- Their visual size should remain constant across different temporal resolutions.

When a deadline is present at a corresponding position, replace the ordinary square with a rectangular deadline marker.

The marker system must adapt to locally expanded, collapsed, and combined time periods.

### 4.4. Visual Occlusion Rules

Avoid drawing redundant reference markers underneath more meaningful visual elements.

- If a circular interval handle occupies the position of a square marker, hide that square.
- If a connecting interval line passes through a square marker, hide that square.
- Ensure that overlapping visual elements remain distinguishable without producing unnecessary visual clutter.

The ordinary reference markers should remain subordinate to the actual scheduling information.

## 5. Deadline Refinement

Use a lighter color for the deadline flag.

The deadline should remain clearly identifiable but should not visually dominate the task tree or the Gantt interval representation.

Reuse existing theme colors or semantic color variables where appropriate, ensuring sufficient contrast in both light and dark themes.

## 6. Workspace Management

Simplify the Workspace management interface by replacing the current expand-and-switch interaction with direct manipulation.

### 6.1. Workspace Navigation

Display workspace names as directly accessible tabs or labels.

- Single-click a workspace name to switch to that workspace.
- Clearly distinguish the active workspace.
- Remove the existing expand-and-switch interaction if it becomes redundant.

### 6.2. Reordering Workspaces

Allow users to reorder workspaces by dragging their names to new positions.

- Provide clear visual feedback indicating the intended insertion position.
- Persist the resulting workspace order.
- Reordering must not affect workspace contents or task hierarchies.

Preserve the existing ability to move tasks or subtrees between workspaces by dragging task handles onto workspace names.

Distinguish workspace-reordering gestures from task-moving gestures.

### 6.3. Renaming Workspaces

Allow users to rename a workspace by double-clicking its name.

Use inline editing rather than requiring a separate management menu.

Follow the existing editing conventions of Branchfold:

- Enter confirms the new name.
- Escape cancels the operation.

### 6.4. Creating Workspaces

Place a "+" icon at the rightmost end of the workspace list.

Clicking this icon should allow the user to create a new workspace.

Reuse the existing workspace creation logic and preserve the ability to create a workspace by dropping a task subtree onto the appropriate creation target.

### 6.5. Deleting Workspaces

Introduce a drag-to-delete interaction consistent with the existing drag-based action system.

When a workspace is being dragged, expose an appropriate deletion target.

Dropping the workspace onto this target should initiate the existing workspace deletion procedure, including its safeguards against accidental deletion.

Preserve the requirement that at least one workspace must remain.

## 7. Implementation Principles

### 7.1. Separate Semantic Data from View State

Maintain a clear distinction between:

- Task hierarchy and scheduling data.
- Workspace organization.
- Global timeline resolution.
- Local time-period expansion state.
- Combined time-period state.
- Timeline viewport state.

Expanding, collapsing, combining, or navigating time periods should not modify the actual scheduling data of any task.

### 7.2. Maintain a Unified Source of Truth

The ordinary task tree and its Gantt representation must share the same underlying task data.

Avoid duplicating task entities, hierarchical relationships, or visibility states solely for the Gantt view.

### 7.3. Preserve Existing Functionality

Do not unnecessarily redesign unrelated Workspace functionality.

Pay particular attention to existing:

- Task editing and selection.
- Subtree expansion and collapse.
- Drag-and-drop interactions.
- Cross-workspace task movement.
- Undo/redo behavior.
- Workspace persistence.
- Import/export behavior.
- Light and dark themes.

### 7.4. Resolve Ambiguities Before Major Architectural Changes

Treat the above requirements as a product and interaction specification rather than a prescribed technical implementation.

If an existing architectural constraint or an unresolved interaction detail materially affects the design, explain the issue and propose suitable alternatives before introducing a major architectural change.

Prefer incremental, testable changes over a wholesale rewrite.

### 7.5. Verification

Verify the implementation using representative scenarios, including:

- Tasks with and without temporal information.
- Deeply nested task trees.
- Synchronized task-tree expansion and collapse.
- Nested local timeline expansions.
- Global time-scale transitions.
- Combined time periods.
- Correct interval and deadline positioning under non-uniform temporal resolution.
- Workspace reordering, renaming, creation, and deletion.
- Existing cross-workspace task movement.

The final result should feel like a coherent extension of Branchfold's hierarchical interaction model.