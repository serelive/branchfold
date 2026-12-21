# Get started

[Branchfold help](index.md)

## Try a project

Open the [hosted app](https://serelive.github.io/branchfold/) over HTTPS in a current browser. The hosted version follows releases from the main branch. A development checkout may contain newer features.

1. Choose **+ Add root task** and type a project name such as “Prepare a talk”.
2. Press **Esc** to enter navigation, then **C** to add a child. Type “Choose examples”, press **Enter** and type “Rehearse”.
3. Click the handle of a leaf to finish it. Click the project handle to fold or expand the branch. Drag a handle to reorganize the tree.

Use [keyboard shortcuts](guide/editing.md#keyboard-shortcuts) to keep editing or [schedule a task](guide/schedule.md). Browser workspaces share a goal map and queues. Localhost and the hosted app have separate storage. [Back up all workspaces](guide/files.md#import-and-export-task-trees) before switching sites or profiles.

## Run a local checkout

Install Node.js (22.12 or newer) and npm. Download and extract the source from [GitHub](https://github.com/Serelive/branchfold) or use an existing checkout. In a terminal at the repository root, run the following commands.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite and keep the server running. No account or backend is needed.

## Use VS Code

Install VS Code and make its `code` command available in your shell. Follow the checkout steps through `npm ci`. The extension runs from the checkout and needs no Vite server. [Launch the extension and open a document](guide/files.md#edit-a-project-document-in-vs-code).

Each document has its own tree, goals and dates. Try a copy first. **Save document** rewrites the file as checklist Markdown and omits headings, separate notes and other unstructured text.
