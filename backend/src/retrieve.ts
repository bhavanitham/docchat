import { pool } from "./db.js";
import { embed, vec } from "./embed.js";

export type Hit = { id: number; page: number; kind: string; content: string; doc: string; sim: number };

// Every query filters on user_id, so one user's chunks can never be returned for another.
export async function retrieve(userId: number, question: string, k = 6) {
  const [qv] = await embed([question]);
  const vecRows = (await pool.query(
    `SELECT c.id, c.page, c.kind, c.content, d.name AS doc, 1 - (c.embedding <=> $1) AS sim
     FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE c.user_id = $2 ORDER BY c.embedding <=> $1 LIMIT 20`, [vec(qv), userId])).rows as Hit[];

  const words = [...new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])].slice(0, 30);
  const kwRows = words.length ? (await pool.query(
    `SELECT c.id, c.page, c.kind, c.content, d.name AS doc, 0 AS sim
     FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE c.user_id = $2 AND c.tsv @@ to_tsquery('english', $1)
     ORDER BY ts_rank(c.tsv, to_tsquery('english', $1)) DESC LIMIT 20`, [words.join(" | "), userId])).rows as Hit[] : [];

  // Reciprocal rank fusion of the two rankings
  const score = new Map<number, number>(); const byId = new Map<number, Hit>();
  for (const list of [vecRows, kwRows]) list.forEach((h, i) => {
    byId.set(h.id, { ...byId.get(h.id), ...h, sim: Math.max(byId.get(h.id)?.sim ?? 0, h.sim) });
    score.set(h.id, (score.get(h.id) ?? 0) + 1 / (60 + i));
  });
  const hits = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => byId.get(id)!);
  const bestSim = vecRows[0]?.sim ?? 0;
  return { hits, bestSim, kwCount: kwRows.length };
}
