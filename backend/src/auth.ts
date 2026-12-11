import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { pool } from "./db.js";

const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error("JWT_SECRET is not set");

export type AuthedRequest = Request & { userId: number };

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.COOKIE_SECURE === "true", maxAge: 7 * 24 * 3600 * 1000 };
const creds = z.object({ email: z.string().email().max(200).transform((s) => s.toLowerCase()), password: z.string().min(8).max(200) });

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const p = jwt.verify(req.cookies?.token ?? "", SECRET!) as { uid: number };
    (req as AuthedRequest).userId = p.uid;
    next();
  } catch {
    res.status(401).json({ error: "Please sign in." });
  }
}

export const authRouter = Router();
authRouter.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 }));

const issue = (res: Response, uid: number) =>
  res.cookie("token", jwt.sign({ uid }, SECRET!, { expiresIn: "7d" }), cookieOpts);

authRouter.post("/register", async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Use a valid email and a password of at least 8 characters." });
  const hash = await bcrypt.hash(p.data.password, 12);
  try {
    const r = await pool.query("INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id", [p.data.email, hash]);
    issue(res, r.rows[0].id);
    res.json({ email: p.data.email });
  } catch {
    res.status(409).json({ error: "That email is already registered." });
  }
});

authRouter.post("/login", async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Enter your email and password." });
  const r = await pool.query("SELECT id,password_hash FROM users WHERE email=$1", [p.data.email]);
  const ok = r.rows[0] && (await bcrypt.compare(p.data.password, r.rows[0].password_hash));
  if (!ok) return res.status(401).json({ error: "Email or password is incorrect." });
  issue(res, r.rows[0].id);
  res.json({ email: p.data.email });
});

authRouter.post("/logout", (_req, res) => { res.clearCookie("token"); res.json({ ok: true }); });

authRouter.get("/me", requireAuth, async (req, res) => {
  const r = await pool.query("SELECT email FROM users WHERE id=$1", [(req as AuthedRequest).userId]);
  if (!r.rows[0]) return res.status(401).json({ error: "Please sign in." });
  res.json({ email: r.rows[0].email });
});
