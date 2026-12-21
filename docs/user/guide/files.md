# Import, export and recover work

[Branchfold help](../index.md)

**Markdown conversion keeps checklist tasks.** Export and VS Code Save omit headings, separate notes and other unstructured content. Keep an original copy of mixed-content files.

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

**Back up your current work first. This restore cannot be undone.** Appearance preferences stay local.

In the browser, click **Import** beside Markdown or JSON and select an **All information** backup up to 16 MB. Check the workspace names, task counts, goals, queue entries and deadlines in the preview. **Replace all workspaces** replaces every workspace and tool list, the goal map, the queue and all deadlines, regardless of import mode. Any section omitted on export is empty after restore.

## Export a PDF

Drag a task’s circle onto **Export as PDF**. A root exports its entire project. Any other task exports that task and its descendants. The original stays in place.

For a whole workspace, open **Settings → Import and export**. Choose **Workspace** in the PDF row and click **Export**. VS Code calls this scope **Document** and opens a Save As dialog. You can also choose **Selected project** to include the root containing the active task, or **Selected subtree** to start at the active task.

**Check the scope before sharing.** The PDF includes folded, hidden and archived items within that scope. It shows completion marks, tools, scheduled dates and a count of completed items. The PDF omits deadlines, the queue view and the goal map. Use Markdown or JSON to import the tree again.

## Edit a project document in VS Code

After [installing the dependencies](../getting-started.md#run-a-local-checkout), launch the development host from the repository root with the VS Code command-line launcher available.

```sh
npm run build:extension
code --extensionDevelopmentPath="$PWD/extension" "$PWD"
```

Run **Branchfold: Open Markdown Task Document** in the Command Palette and choose a file. The extension uses the same task UI and editing gestures as the web app. Edits stay in its working tree until **Save document** or Ctrl/Cmd+S. Saving replaces the file with its structured checklist and goal map. Headings, notes, and other unstructured content are omitted. **Open source** shows the attached document, where editor undo can restore the previous content after a save.

External changes refresh a clean view automatically. If you have unsaved tree edits, the extension keeps them and shows a conflict. Review the source, export your local tree, or choose **Reload source** and confirm discarding local edits. Resolve existing unsaved source-editor changes before saving from Branchfold. Closing a view with unsaved edits opens an untitled recovery document containing those tasks. A recovery draft is also kept in VS Code workspace state until saved or explicitly discarded.

The [Markdown reference](../reference/markdown-storage.md) describes the conversion format and save behavior.

## Automatic backups

**VS Code** keeps a timestamped copy of the original Markdown before **Save document** replaces its contents. Run **Branchfold: Reveal Markdown Backups** in the Command Palette. Each document has a separate folder in the extension’s global storage. Open the copy with the matching filename and timestamp in a text editor. Copy the content you need back into your project. The backup includes headings, notes and original formatting. If the copy fails, Branchfold stops the save.

**Browser** backups are optional. Open **Settings → Automatic JSON backup → Choose backup folder**. Choose a private folder outside your repositories and grant write access. This backs up **all saved workspaces** with tool lists, goals, queue and deadlines regardless of manual export settings.

Each open tab creates a timestamped JSON file and updates it about a second after changes stop. Wait for **Backup up to date** before closing the tab. If you edit during a write, the status stays pending until the latest changes are backed up. A reload or full restore starts a new file.

Changing the folder or choosing **Stop backups** applies across Branchfold tabs on the same site in this browser profile. Existing copies stay in place. If the browser requires permission again, reselect the folder. Keep editing in one tab to avoid conflicting task changes.

Use [Restore all workspaces](#restore-all-workspaces) to recover from JSON. If the browser lacks folder access or reports a backup failure, use [manual export](#import-and-export-task-trees). Edits that failed to save to browser storage require manual export.

Both hosts keep older files until you remove them. Backups contain readable project data, including hidden tasks. Review old copies periodically and keep sensitive files private.

## Saving and recovery

The browser saves each workspace in localStorage. Use the same browser profile and URL to return to your workspaces, and keep one editing tab open at a time. Clearing site data removes all local workspaces and the shared map. Keep an [All information backup](#restore-all-workspaces) outside the browser.

Version 1 JSON backups still open as single trees. Undo can reverse a single-tree import or task deletion during the session. Workspace deletion and full restore are permanent. Outline history holds up to 100 changes, groups continuous title edits, and resets on reload.

If saved data cannot be read, the app preserves it and pauses editing. If saving fails, edits remain in memory and the app prompts you to export them. Task content stays local.

The VS Code extension keeps its working tree separate from browser storage and saves only on request.
