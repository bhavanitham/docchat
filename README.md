# Chat with your documents

Sign up, upload PDFs / text files, and ask questions in plain language. Every answer shows the document and page it came from, and the app says "not found" instead of guessing.

## Run it

**Verified path (no Docker).** Needs Node 20+, a Postgres with the `vector` extension (a free Neon project works), and an LLM key.

1. `cp .env.example .env` (Windows: `copy .env.example .env`) and fill in:
   - `DATABASE_URL` (direct connection string, ending `?sslmode=require`)
   - `JWT_SECRET` (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - LLM: either `LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`, or `LLM_PROVIDER=openai-compatible` + `LLM_API_KEY` + `LLM_MODEL` (tested with Gemini's free tier)
2. Terminal 1: `cd backend && npm install && npm run local` (wait for "backend ready")
3. Terminal 2: `cd frontend && npm install && npm run dev`
4. Open http://localhost:3000. The first upload is slow: the local embedding model downloads once.

**Docker path (`./start.sh` / `docker compose up --build`): written but NOT verified.** I developed on a machine without virtualization, so I never ran it. Treat it as untested.

## How it works

- **Ingestion.** PDFs are parsed with pdf.js using text coordinates: lines are rebuilt from positions and rows with wide column gaps become Markdown tables. Chunks never cross page boundaries, so every citation is a real page. Tables stay whole (an oversized table is split by rows with the header repeated).
- **Search.** Chunks are embedded locally (all-MiniLM-L6-v2, 384 dims, no API key) and stored in Postgres + pgvector. Retrieval is hybrid: vector similarity and keyword (Postgres full-text) merged with reciprocal rank fusion.
- **Answering.** The top excerpts go to the LLM as numbered `<document>` blocks. The model must call an `answer` tool returning `found`, `answer` and `citations`. Invalid or empty citations become a refusal.
- **Not guessing.** If retrieval is weak (best similarity below `MIN_SIMILARITY` and no keyword hit) the LLM is never called. If the model says the answer isn't there, the user sees "Not found in your documents".

## How each user concern is handled

| Concern | What the code does |
|---|---|
| Wrong answer worse than none; show sources | Refusal gate, forced structured output, citation validation, evidence panel with the full passage (tables rendered as tables) |
| Private documents | Every search query filters on `user_id` in SQL; httpOnly session cookie; ownership checked on delete. Tested with a second account |
| Newer versions | Re-uploading the same filename swaps old for new in one transaction (old chunks gone, version +1). If parsing fails, the old version stays |
| Long PDFs with tables | Layout-aware parsing and table-preserving chunks (see limits below) |
| Documents by other people | Excerpts are untrusted data: tagged, `<` escaped, system prompt forbids following them; answers are stripped of URLs, links, images and HTML before display. Tested with a hostile file |
| Delete means gone | `DELETE` removes the document row; chunks and embeddings cascade. The original file is never stored |

## Decisions and trade-offs

- **Postgres + pgvector instead of a separate vector DB.** One system, so the per-user filter and the deletion cascade are plain SQL I can reason about and test.
- **Local embeddings.** No second API key, and document text isn't sent to an embedding vendor. Cost: slower first run and weaker retrieval than larger models.
- **Replace-on-same-filename versioning.** Simple and predictable. It means no version history and a renamed file counts as a new document.
- **Refuse early.** Better to say "not found" too often than to answer wrongly. The similarity threshold (0.30) is a guess I have not tuned on a labelled set.
- **No original file storage.** Smaller attack surface and easier deletion, but no "view original" and no re-parse without re-upload.

## What I chose not to build

OCR for scanned PDFs (they are rejected with a clear message), email verification and password reset, storage quotas and per-user rate limits beyond login/chat, sentence-level highlighting, streaming answers, an evaluation set, admin tools, and a CSRF token (cookies are `SameSite=Lax` and the API only accepts JSON or multipart from the same origin).

## Biggest risks

1. **Faithfulness is not proven by a citation.** The model can cite a real passage that doesn't fully support a sentence, or add something from its own knowledge. I added a rule ("answer only what was asked") after seeing an unrelated fact appear. A sentence-level verification step is the real fix.
2. **Prompt injection can't be fully eliminated.** My defenses reduce it (untrusted tagging, output stripping, forced tool output) and one hostile test file passed, but that is one test.
3. **Free-tier LLM privacy.** With a free Gemini key, prompts containing document excerpts go to Google under free-tier terms that may allow data use. That conflicts with "my documents are private". A paid or zero-retention provider is needed for real users.
4. **Deleted data may persist at the provider.** Postgres keeps dead rows until vacuum, and hosted databases (including Neon's history/backups) can retain data for a window after deletion.
5. **Table and layout detection is heuristic.** Closely spaced columns, merged cells and multi-column pages can be misread. Scanned PDFs are unsupported.
6. **Retrieval quality is unmeasured.** The threshold and chunk sizes need a real evaluation set.
7. **Dependencies.** `npm audit` reports known vulnerabilities (e.g. multer 1.x). Next.js was upgraded to a patched 14.2.x, and another Next.js security release was announced for 15 Dec 2026.

## Tests

`cd backend && npm test` runs 3 unit tests (table detection, chunking, output sanitizing). Manual tests I ran: refusal on an out-of-scope question, citations, re-upload (Version 2 replaces Version 1), delete, a second account seeing none of the first account's files, and a hostile instruction file.

## AI tooling

See `CLAUDE.md` and `AI_SETUP.md`.
