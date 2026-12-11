import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { pool } from "./db.js";
import { requireAuth, type AuthedRequest } from "./auth.js";
import { parsePdf, parseText } from "./parse.js";
import { chunkBlocks } from "./chunk.js";
import { embed, vec } from "./embed.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });
export const docsRouter = Router();
docsRouter.use(requireAuth);

docsRouter.get("/", async (req, res) => {
  const r = await pool.query("SELECT id,name,version,pages,chunk_count,uploaded_at FROM documents WHERE user_id=$1 ORDER BY uploaded_at DESC", [(req as AuthedRequest).userId]);
  res.json(r.rows);
});

docsRouter.post("/", upload.single("file"), async (req, res) => {
  const uid = (req as AuthedRequest).userId;
  const f = req.file;
  if (!f) return res.status(400).json({ error: "Choose a file to upload." });
  const name = path.basename(f.originalname).replace(/[^\w .()\-]/g, "_").slice(0, 120);
  const ext = path.extname(name).toLowerCase();
  try {
    let parsed;
    if (ext === ".pdf") {
      if (f.buffer.subarray(0, 5).toString() !== "%PDF-") return res.status(400).json({ error: "That file isn't a valid PDF." });
      parsed = await parsePdf(f.buffer);
    } else if (ext === ".txt" || ext === ".md") parsed = parseText(f.buffer);
    else return res.status(400).json({ error: "Upload a PDF, .txt or .md file." });

    const chunks = chunkBlocks(parsed.blocks);
    if (!chunks.length) return res.status(400).json({ error: "No readable text found in this file." });
    const vectors = await embed(chunks.map((c) => (c.kind === "table" ? "Table:\n" : "") + c.content));

    // Swap in one transaction: if anything fails the old version stays intact;
    // if it succeeds the old version's chunks are gone before anyone can query again.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const old = await client.query("DELETE FROM documents WHERE user_id=$1 AND name=$2 RETURNING version", [uid, name]);
      const version = (old.rows[0]?.version ?? 0) + 1;
      const d = await client.query(
        "INSERT INTO documents(user_id,name,version,pages,chunk_count) VALUES($1,$2,$3,$4,$5) RETURNING id,name,version,pages,chunk_count,uploaded_at",
        [uid, name, version, parsed.pages, chunks.length]);
      for (let i = 0; i < chunks.length; i++)
        await client.query("INSERT INTO chunks(document_id,user_id,page,kind,content,embedding) VALUES($1,$2,$3,$4,$5,$6)",
          [d.rows[0].id, uid, chunks[i].page, chunks[i].kind, chunks[i].content, vec(vectors[i])]);
      await client.query("COMMIT");
      res.json({ ...d.rows[0], replaced: !!old.rows[0] });
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  } catch (e: any) {
    console.error("upload failed:", e?.message);
    res.status(422).json({ error: e?.message?.includes("extractable") ? e.message : "We couldn't process that file. Check that it isn't corrupted or password-protected." });
  }
});

// Hard delete: chunks, embeddings and the document row are removed (FK cascade). We never store the original file.
docsRouter.delete("/:id", async (req, res) => {
  const r = await pool.query("DELETE FROM documents WHERE id=$1 AND user_id=$2", [Number(req.params.id), (req as unknown as AuthedRequest).userId]);
  res.json({ deleted: r.rowCount === 1 });
});
