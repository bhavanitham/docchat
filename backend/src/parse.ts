// Layout-aware PDF extraction. Plain text extraction flattens tables into
// word soup, so we rebuild lines from item coordinates and detect table rows
// by their wide column gaps, then emit them as Markdown tables.
export type Block = { page: number; kind: "text" | "table"; text: string };

type Item = { str: string; x: number; y: number; w: number };
const COL_GAP = 12; // pts: a gap wider than this starts a new cell

export function itemsToLines(items: Item[]): string[][] {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Item[][] = [];
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last[0].y - it.y) <= 3) last.push(it);
    else rows.push([it]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let prevEnd = -Infinity;
    for (const it of row) {
      const gap = it.x - prevEnd;
      if (cells.length === 0 || gap > COL_GAP) cells.push(it.str.trim());
      else cells[cells.length - 1] += (gap > 1 ? " " : "") + it.str.trim();
      prevEnd = it.x + it.w;
    }
    return cells;
  });
}

export function linesToBlocks(lines: string[][], page: number): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let table: string[][] = [];
  const flushPara = () => { if (para.length) blocks.push({ page, kind: "text", text: para.join(" ") }); para = []; };
  const flushTable = () => {
    if (table.length >= 2) {
      const width = Math.max(...table.map((r) => r.length));
      const rows = table.map((r) => [...r, ...Array(width - r.length).fill("")]);
      const md = rows.map((r) => "| " + r.join(" | ") + " |");
      md.splice(1, 0, "| " + rows[0].map(() => "---").join(" | ") + " |");
      blocks.push({ page, kind: "table", text: md.join("\n") });
    } else if (table.length === 1) para.push(table[0].join(" "));
    table = [];
  };
  for (const cells of lines) {
    if (cells.length >= 3) { flushPara(); table.push(cells); }
    else { flushTable(); para.push(cells.join(" ")); if (/[.!?:]$/.test(cells.join(" ")) && para.join(" ").length > 400) flushPara(); }
  }
  flushTable(); flushPara();
  return blocks;
}

export async function parsePdf(buf: Buffer): Promise<{ blocks: Block[]; pages: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true, isEvalSupported: false }).promise;
  const blocks: Block[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const items: Item[] = content.items
      .filter((i: any) => typeof i.str === "string")
      .map((i: any) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    blocks.push(...linesToBlocks(itemsToLines(items), p));
  }
  const chars = blocks.reduce((n, b) => n + b.text.length, 0);
  if (chars < 30 * doc.numPages) throw new Error("This PDF has little or no extractable text (it may be a scan). Scanned PDFs are not supported yet.");
  return { blocks, pages: doc.numPages };
}

export function parseText(buf: Buffer): { blocks: Block[]; pages: number } {
  const text = buf.toString("utf8");
  const blocks = text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).map((t) => ({ page: 1, kind: "text" as const, text: t }));
  if (!blocks.length) throw new Error("This file is empty.");
  return { blocks, pages: 1 };
}
