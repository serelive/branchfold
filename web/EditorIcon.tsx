const paths = {
  matrix: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
  shrink: 'M10 4v6H4m10-6v6h6M4 14h6v6m4 0v-6h6',
  gantt: 'M3 4h9v2H3zM8 11h13v2H8zM5 18h10v2H5z',
  goals: 'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z M8 11l8-5M8 13l8 5',
  flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  queue: 'M7 3v4m10-4v4M4 5h16v16H4zM4 10h16M8 14h8M8 17h5',
  branch: 'M5 20V6m0 9h5a6 6 0 0 0 6-6M5 11a5 5 0 0 0 5-5V3H5v3m11 3a5 5 0 0 1 5-5v5h-5Z',
  undo: 'm8 5-5 5 5 5M3 10h11a6 6 0 0 1 6 6v2',
  redo: 'm16 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2',
  settings: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  down: 'm6 9 6 6 6-6',
  keyboard: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  tool: 'M4 4h9l8 8-9 9-8-8ZM9 9h.1',
};

export default function EditorIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" className="editor-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
