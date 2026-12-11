import type { Block } from "./parse.js";
export type Chunk = { page: number; kind: "text" | "table"; content: string };

const MAX_TEXT = 1200;
const MAX_TABLE = 3000;

// Chunks never cross page boundaries, so every citation is a real page.
// Tables stay whole; an oversized table is split by rows with the header repeated,
// so each piece is still readable on its own.
export function chunkBlocks(blocks: Block[]): Chunk[] {
  const out: Chunk[] = [];
  let buf = ""; let bufPage = 0;
  const flush = () => { if (buf.trim()) out.push({ page: bufPage, kind: "text", content: buf.trim() }); buf = ""; };
  for (const b of blocks) {
    if (b.kind === "table") {
      flush();
      if (b.text.length <= MAX_TABLE) { out.push({ page: b.page, kind: "table", content: b.text }); continue; }
      const [h1, h2, ...rows] = b.text.split("\n");
      let cur = [h1, h2];
      for (const r of rows) {
        if ((cur.join("\n") + "\n" + r).length > MAX_TABLE && cur.length > 2) { out.push({ page: b.page, kind: "table", content: cur.join("\n") }); cur = [h1, h2]; }
        cur.push(r);
      }
      if (cur.length > 2) out.push({ page: b.page, kind: "table", content: cur.join("\n") });
      continue;
    }
    if (bufPage !== b.page) { flush(); bufPage = b.page; }
    for (const piece of splitLong(b.text)) {
      if (buf && (buf.length + piece.length) > MAX_TEXT) flush(), (bufPage = b.page);
      buf += (buf ? "\n\n" : "") + piece;
    }
  }
  flush();
  return out;
}

function splitLong(t: string): string[] {
  if (t.length <= MAX_TEXT) return [t];
  const sentences = t.match(/[^.!?]+[.!?]+\s*|[^.!?]+$/g) ?? [t];
  const parts: string[] = []; let cur = "";
  for (const s of sentences) { if (cur.length + s.length > MAX_TEXT && cur) { parts.push(cur.trim()); cur = ""; } cur += s; }
  if (cur.trim()) parts.push(cur.trim());
  return parts.flatMap((p) => (p.length > MAX_TEXT * 1.5 ? p.match(new RegExp(`.{1,${MAX_TEXT}}`, "gs"))! : [p]));
}
