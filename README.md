# Branchfold / 丛序

*A living task tree for plans that evolve with action.*

Branchfold is an experimental, local-first task tree editor. Break a rough objective into actionable parts, focus on a subtree, and revise the plan as work develops.

**[Try the web app](https://serelive.github.io/branchfold/)** · [User guide](docs/user-guide.md) · [Contributing](CONTRIBUTING.md) · [Development plan](BRANCHES.md)

## What works today

- One editor for Markdown checklists and JSON backups, in the browser and VS Code.
- Keyboard editing, drag and drop, subtree focus, completion, and undo/redo.
- Multiple tool labels per task, directory-style guides, light/dark themes, and English/Chinese controls.
- Independent [browser workspaces](docs/user-guide.md#browser-workspaces) with [All and Deadlines views](docs/user-guide.md#browse-across-workspaces) and [Markdown and JSON exports](docs/user-guide.md#import-and-export-task-trees) for one workspace or all of them.
- [Export a PDF](docs/user-guide.md#export-a-pdf) of a workspace, project or subtree from Settings or by dragging a task.
- [Archive projects and hide finished subtasks](docs/user-guide.md#archive-projects-and-hide-subtasks) with separate visibility controls.
- A [goal map](docs/user-guide.md#long-term-goals) that connects long-term goals to deliverable projects. Select a card to trace its paths in both directions, or use **Auto-layout** to reduce crossings.
- An [Eisenhower Matrix](docs/user-guide.md#eisenhower-matrix) beside the active tree. Drag a branch to assign urgency and importance, check off tasks in the panel or open a quadrant as an editable tree.
- A [time queue](docs/user-guide.md#time-queue) for planning work and a separate [Deadlines view](docs/user-guide.md#deadlines) for due dates. Dragging a task in Queue highlights its deadline. [Inherited tags](docs/user-guide.md#give-queued-tasks-context) identify each task’s branch across browser workspaces or within a VS Code document.
- A [Gantt timeline](docs/user-guide.md#gantt-chart) alongside the active task tree. Expand individual days and hours, then drag the Queue start and planned end in 15-minute steps. Deadlines stay fixed.
- Explicit file saving and conflict recovery in VS Code.

Markdown imports extract checklist tasks. **Markdown export and extension Save omit headings, separate notes and other unstructured content.** Opening a file leaves it unchanged. See [saving and recovery](docs/user-guide.md#saving-and-recovery) before editing a mixed-content document.

The longer-term direction is a Markdown-native project interface with project-file links. Artifact navigation and real-project workflow evaluation remain [planned work](BRANCHES.md).

## Run locally

Install Node.js (the version in [`.nvmrc`](.nvmrc) is recommended; minimum 22.12) and npm:

```sh
git clone https://github.com/Serelive/branchfold.git
cd branchfold
npm ci
npm run dev
```

Open the URL printed by Vite and keep the server running. No account or backend is needed. Use a current browser; open the hosted app over HTTPS.

For the VS Code development extension:

```sh
npm run build:extension
code --extensionDevelopmentPath="$PWD/extension" "$PWD"
```

Run **Branchfold: Open Markdown Task Document** from the Command Palette. The extension currently loads from this checkout, rather than a published Marketplace release.

## Data and backups

The web app stores workspaces and one shared goal map in your browser profile. It does not sync devices or update imported files. Localhost and the hosted site have separate storage. Before clearing site data, open **Settings → Import and export**, choose **All information**, leave goals, queue and deadlines enabled, and export one Markdown or JSON backup. To share a single tree, choose **Current workspace** and select whether to include its ancestor goals, queue entries and deadlines.

In VS Code, each document has its own map. **Save document** writes the checklist and map together. The extension keeps drafts for recovery.

## Contribute

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for issues, checks, and pull requests. [Documentation](docs/README.md) covers the format, testing, deployment, and product decisions. [AGENTS.md](AGENTS.md) provides coding-agent instructions.

## License

Licensed under [MPL-2.0](LICENSE).

## Security

See [SECURITY.md](SECURITY.md) for supported versions and vulnerability reporting.
