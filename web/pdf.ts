/// <reference types="vite/client" />
import { PDFDocument, PageSizes, StandardFonts, rgb, type PDFFont, type PDFPage } from '@pdfme/pdf-lib';
import fontUrl from '@expo-google-fonts/noto-sans-sc/400Regular/NotoSansSC_400Regular.ttf?url';
import { localDay, queueDate } from './queue';
import { taskTools } from './toolAnnotation';
import { isMarked, type Forest } from './tree';

type Translate = (key: string, values?: Record<string, number>) => string;
type Row = { title: string; details: string; done: boolean; path: number[] };

function rowsFor(nodes: Forest, projectRoots: boolean, t: Translate) {
  const rows: Row[] = [];
  function visit(tasks: Forest, parent: number[]) {
    tasks.forEach((node, i) => {
      const path = [...parent, i + 1];
      const project = projectRoots && !parent.length;
      const marked = isMarked(node, project);
      const details = [marked && t(project ? 'Archived' : 'Hidden'), queueDate(node), ...taskTools(node)];
      rows.push({ title: node.title.trim() || t('Untitled task'), done: node.done, path,
        details: details.filter(Boolean).join('  ·  ') });
      visit(node.children, path);
    });
  }
  visit(nodes, []);
  return rows;
}

// Use PDF's built-in faces for basic Latin. Load and subset Noto only when needed.
async function fontsFor(pdf: PDFDocument, strings: string[]) {
  if (strings.every(text => /^[\x00-\x7f·]*$/.test(text))) {
    return { body: await pdf.embedFont(StandardFonts.Helvetica), strong: await pdf.embedFont(StandardFonts.HelveticaBold) };
  }
  const [kit, response] = await Promise.all([import('fontkit'), fetch(fontUrl)]);
  if (!response.ok) throw new Error('Font unavailable');
  pdf.registerFontkit(kit);
  const body = await pdf.embedFont(await response.arrayBuffer(), { subset: true });
  return { body, strong: body };
}

const [width, height] = PageSizes.A4;
const left = 42, right = width - left, bottom = 64;
const ink = rgb(.125, .18, .17), green = rgb(.17, .32, .23), muted = rgb(.34, .42, .39);
const guide = rgb(.78, .84, .79), paper = rgb(1, 1, 1);
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Prefer word boundaries, then split a long token or CJK run at grapheme boundaries.
function wrap(text: string, font: PDFFont, size: number, available: number) {
  const lines: string[] = [];
  const space = font.widthOfTextAtSize(' ', size);
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '', used = 0;
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      const w = font.widthOfTextAtSize(word, size);
      if (line && used + space + w > available) {
        lines.push(line); line = ''; used = 0;
      }
      if (w <= available) {
        if (line) { line += ' '; used += space; }
        line += word; used += w;
      } else {
        for (const { segment } of segmenter.segment(word)) {
          const advance = font.widthOfTextAtSize(segment, size);
          if (used + advance > available && line) { lines.push(line); line = ''; used = 0; }
          line += segment; used += advance;
        }
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function renderPdf(nodes: Forest, scope: 'Workspace' | 'Document' | 'Project' | 'Subtree',
  name: string, t: Translate) {
  const pdf = await PDFDocument.create();
  const rows = rowsFor(nodes, scope !== 'Subtree', t);
  const label = t(scope);
  const summary = t('{done} of {total} completed', { done: rows.filter(r => r.done).length, total: rows.length });
  const { body, strong } = await fontsFor(pdf, [label, name, summary, ...rows.flatMap(r => [r.title, r.details])]);
  const supported = new Set(body.getCharacterSet());
  // Keep unsupported symbols identifiable instead of emitting empty glyphs.
  const printable = (text: string) => Array.from(text.normalize(), char => {
    const code = char.codePointAt(0)!;
    return supported.has(code) || /\s/.test(char) ? char : '[U+' + code.toString(16).toUpperCase() + ']';
  }).join('');
  const date = localDay();
  pdf.setTitle(name);
  pdf.setCreator('Branchfold');
  let page: PDFPage = pdf.addPage(PageSizes.A4), y = 0;
  function rule(sheet: PDFPage, at: number) {
    sheet.drawLine({ start: { x: left, y: at }, end: { x: right, y: at }, thickness: .7, color: guide });
  }
  function header() {
    y = height - 47;
    page.drawText('Branchfold', { x: left, y, font: strong, size: 13, color: green });
    const stamp = label + '   /   ' + date;
    page.drawText(stamp, { x: right - body.widthOfTextAtSize(stamp, 10), y, font: body, size: 10, color: muted });
    rule(page, y - 13);
    y -= 43;
  }
  function room(points: number) {
    if (y - points >= bottom) return;
    page = pdf.addPage(PageSizes.A4);
    header();
  }
  function marker(x: number, cy: number, done: boolean) {
    page.drawCircle({ x, y: cy, size: 5, borderWidth: 1.3, color: done ? green : paper, borderColor: green });
    if (done) {
      const joint = { x: x - .8, y: cy - 1.9 };
      page.drawLine({ start: { x: x - 3, y: cy + .3 }, end: joint, thickness: 1.2, color: paper });
      page.drawLine({ start: joint, end: { x: x + 3, y: cy + 2 }, thickness: 1.2, color: paper });
    }
  }

  header();
  if (scope === 'Workspace' || scope === 'Document') {
    for (const line of wrap(printable(name), strong, 21, right - left)) {
      room(0);
      page.drawText(line, { x: left, y, font: strong, size: 21, color: ink });
      y -= 28;
    }
    y -= 8;
  }
  const anchors: { y: number; page: PDFPage }[] = [];
  for (const [index, row] of rows.entries()) {
    const depth = row.path.length - 1;
    const x = left + 6 + Math.min(depth, 12) * 17;
    const size = depth ? 11 : 14;
    const font = depth ? body : strong;
    const available = right - x - 14;
    const prefix = depth > 12 ? row.path.join('.') + '  ' : '';
    const lines = wrap(prefix + printable(row.title), font, size, available);
    const details = row.details ? wrap(printable(row.details), body, 9, available) : [];
    const leading = depth ? 16 : 20;
    if (!depth && row !== rows[0]) y -= 13;
    // Keep normal rows intact. An exceptionally long row can span several pages.
    const block = (lines.length - 1) * leading + details.length * 14;
    const hasChild = rows[index + 1]?.path.length > row.path.length;
    const keep = block + (hasChild ? leading + 9 : 0);
    room(keep <= height - 90 - bottom ? keep : 0);
    for (const [i, line] of lines.entries()) {
      room(0);
      if (!i) {
        const cy = y + size * .33;
        if (depth && depth <= 12) {
          const last = anchors[depth - 1];
          const joint = { x: x - 17, y: cy };
          const top = last.page === page ? last.y : height - 68;
          page.drawLine({ start: { x: joint.x, y: top }, end: joint, thickness: 1, color: guide });
          page.drawLine({ start: joint, end: { x: x - 9, y: cy }, thickness: 1, color: guide });
          anchors[depth - 1] = { y: cy, page };
        }
        anchors[depth] = { y: cy - 9, page };
        marker(x, cy, row.done);
      }
      page.drawText(line, { x: x + 14, y, size, font, color: row.done ? muted : depth ? ink : green });
      y -= leading;
    }
    for (const line of details) {
      room(0);
      page.drawText(line, { x: x + 14, y, font: body, size: 9, color: green });
      y -= 14;
    }
    y -= 9;
  }
  const pages = pdf.getPages();
  pages.forEach((sheet, index) => {
    rule(sheet, 46);
    sheet.drawText(summary, { x: left, y: 29, font: body, size: 9, color: muted });
    const count = (index + 1) + ' / ' + pages.length;
    sheet.drawText(count, { x: right - body.widthOfTextAtSize(count, 9), y: 29, font: body, size: 9, color: muted });
  });
  return pdf.save();
}
