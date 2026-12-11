# Chat with Your Documents

DocChat is an AI-powered document assistant that lets users upload PDFs and text files, ask questions in natural language, and receive evidence-based answers with document names and page-level citations. If information is unavailable, it responds with **"Not found in your documents"** instead of guessing.

## Run it

**Requirements:** Node.js 20+, PostgreSQL with pgvector, and an LLM API key.

1. Clone the repository:

```bash
git clone https://github.com/bhavanitham/docchat.git
cd docchat
```

2. Configure `.env` using `.env.example` with `DATABASE_URL`, `JWT_SECRET`, and your LLM credentials.

3. Start the backend:

```bash
cd backend
npm install
npm run local
```

4. In a new terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

5. Open `http://localhost:3000`.

## How it works

- **Ingestion:** Extracts PDF and text content, preserving page boundaries and table structures.
- **Embeddings:** Generates local embeddings using all-MiniLM-L6-v2.
- **Search:** Combines vector similarity and PostgreSQL full-text search.
- **Answering:** Sends relevant excerpts to an LLM using structured output.
- **Citations:** Validates document references and page numbers before displaying answers.
- **Refusal:** Returns "Not found in your documents" when sufficient evidence is unavailable.

## How each user concern is handled

| User concern | Implementation |
|---|---|
| Incorrect answers | Evidence-based retrieval and refusal mechanism |
| Source verification | Document and page-level citations |
| Document privacy | User-specific database filtering |
| Secure authentication | JWT and httpOnly session cookies |
| Document updates | Transactional replacement with version tracking |
| Document deletion | Cascading deletion of chunks and embeddings |
| Prompt injection | Untrusted document handling and output sanitization |

## Decisions and trade-offs

- **PostgreSQL + pgvector:** Combines relational and vector storage in one database.
- **Local embeddings:** Avoids sending document content to an external embedding service.
- **Hybrid search:** Improves retrieval by combining semantic and keyword matching.
- **Early refusal:** Prioritizes reliable answers over unsupported responses.
- **Replace-on-same-filename:** Simplifies document version management.

## What I chose not to build

- OCR for scanned PDFs.
- Email verification and password reset.
- Storage quotas and advanced rate limiting.
- Sentence-level highlighting.
- Streaming responses.
- Admin dashboard and evaluation framework.

## Biggest risks

1. Citations do not guarantee that every generated statement is fully supported.
2. Prompt injection cannot be completely eliminated.
3. Free-tier LLM providers may have data privacy limitations.
4. Database backups may retain deleted data temporarily.
5. Complex PDF layouts and tables may be misinterpreted.
6. Retrieval accuracy needs further evaluation using a labelled dataset.

## Tests

Run backend tests:

```bash
cd backend
npm test
```

Tests cover table detection, document chunking, and output sanitization.

Manual testing covers authentication, document uploads, citations, refusal handling, document replacement, deletion, user data isolation, and prompt injection resistance.

## AI tooling

- **Claude AI:** AI-assisted development and code generation.
- **CLAUDE.md:** Project-specific AI development instructions.
- **AI_SETUP.md:** AI tooling and configuration guidance.
