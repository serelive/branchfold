# b2 interaction implementation

Branch: `feat/intertwined-roots`. Current behavior is also documented in the [user guide](user-guide.md) and [shared editor reference](shared-editor.md).

## Completed-branch folding

[completedBranches](../web/outlineOperations.ts) folds fully checked branches on confirmed append and replace imports. The [workspace entry rule](shared-editor.md#editing-and-display) now sets root folds separately when opening a tree. Undo of import restores the prior view. Completion, stored task data, and explicit manual expansion behavior are unchanged.

## Selection, attachment, and clipboard

[Selection helpers](../web/selection.ts) implement inclusive visible ranges and document-order, non-overlapping subtree selection. The shared editor keeps active row, selected IDs, and range anchor separate; history restores them. Modifier-clicks are intercepted before title/control actions, and programmatic focus preserves a multi-selection.

[Clipboard operations](../web/clipboard.ts) validate Markdown/JSON with a 2 MB limit. Copy/paste creates fresh IDs. Cut stores session-only pending roots and clipboard identity, displaying dashed outlines without changing the tree. Matching paste performs a stable-ID group move as one history step. Invalid destinations retain the pending cut. Native clipboard events are scoped to the focused editor, including Firefox's body-targeted events and plain-text-only clipboard delivery.

Escape or Undo cancels pre-cut; successful outline Copy or a tree mutation cancels it too. Selection changes leave it intact. Cross-window/application paste acts as a copy because the other host cannot complete this session's cut. Row actions and drag continue to operate on the active cell, not a group. Inside drops now insert the source as the target's first child; keyboard indentation retains its existing sibling-order behavior.

## Validation

Validated 98 automated tests, TypeScript checks, and both builds. Real Firefox checks passed native Ctrl/Cmd-key equivalents (Ctrl on Linux), Ctrl-click toggles, Shift ranges, copy/cut/paste/undo, plain-text clipboard fallback, dashed marker styling, native text paste, and first-child drag attachment. The real VS Code webview passed clipboard-event pre-cut/paste checks plus its save/recovery/conflict suite. Native Fcitx5, macOS/Windows shortcuts, and physical VS Code clipboard shortcuts were not manually tested.
