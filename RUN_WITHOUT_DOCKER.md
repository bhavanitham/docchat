# Run without Docker

1. Install Node.js 20+ (https://nodejs.org, LTS). Check: `node -v`
2. Create a free Postgres at https://neon.tech, copy its connection string (ends with `?sslmode=require`).
3. In the project folder: `cp .env.example .env` (Windows: `copy .env.example .env`), then fill in:
   - ANTHROPIC_API_KEY (paid), OR the free Gemini setup described at the bottom of .env.example
   - DATABASE_URL (the Neon string)
   - JWT_SECRET (any long random string, 32+ characters)
4. Terminal 1:  `cd backend && npm install && npm run local`   (wait for "backend ready")
5. Terminal 2:  `cd frontend && npm install && npm run dev`
6. Open http://localhost:3000
