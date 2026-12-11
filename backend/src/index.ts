import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { migrate } from "./db.js";
import { authRouter, requireAuth, type AuthedRequest } from "./auth.js";
import { docsRouter } from "./documents.js";
import { ask } from "./chat.js";

const app = express();
app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api/auth", authRouter);
app.use("/api/documents", docsRouter);

const body = z.object({
  question: z.string().min(2).max(1000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) })).max(200).optional(), // only the last turns are used (see ask())
});
app.post("/api/chat", requireAuth, rateLimit({ windowMs: 60_000, limit: 20 }), async (req, res) => {
  const p = body.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Type a question (up to 1000 characters)." });
  try { res.json(await ask((req as AuthedRequest).userId, p.data.question, p.data.history)); }
  catch (e: any) { console.error("chat failed:", e?.message); res.status(502).json({ error: "The answer service is unavailable. Try again in a moment." }); }
});
app.get("/api/health", (_q, r) => { r.json({ ok: true }); });

await migrate();
app.listen(Number(process.env.PORT ?? 4000), () => console.log("backend ready"));
