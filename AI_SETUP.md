# AI setup

**Tool:** Claude (chat) generated most of the first draft of the backend, frontend and docs through one long conversation, and I ran, tested and debugged everything locally. Project rules for AI assistants are in `CLAUDE.md`.

**Main prompts (paraphrased):**
1. "Build the take-home from the brief with a simple stack and tell me what only I can do."
2. Debugging prompts built from real terminal output and screenshots (Docker virtualization error, 502 on chat, direct API test results).
3. "Give me an elegant design" for the UI.
4. Review prompts after tests: "this answer added an unrelated fact", "the evidence is cut off".

## One place the AI was wrong, and how I caught it

> **Edit this section into your own words and keep only what you actually saw.**

The AI set the default free LLM model to `gemini-2.5-flash`. Chat answers failed with a 502 in the browser, which told me nothing. Rather than guess, I called the model API directly from the command line with the same settings. The first call returned 400 (my own `.env` line still contained a bracketed note after the model name), and after fixing that it returned 404: Google said that model is no longer available to new users and named `gemini-3.5-flash-lite` instead. The AI's knowledge of model names was stale; the direct test, not the app logs, exposed it.

Other mistakes found while testing:
- **Chat silently broke after 12 messages.** The client sent the whole conversation as history and the server rejected anything over 12 items with a validation error, which the UI displayed as "Not found in your documents". The AI wrote both halves of that contract and missed the interaction. I caught it from a screenshot where a table question failed with the wrong message, and it also meant my earlier delete test could have passed for the wrong reason. Fixed: the client sends only the last 6 turns, the server accepts longer history, and errors now have their own message instead of looking like a refusal.
- Evidence excerpts were cut at 600 characters, so users couldn't read the whole supporting passage (noticed from a screenshot that ended mid-word). Fixed to send the full chunk.
- An answer included an unrelated fact next to the relevant one. Added an "answer only what was asked" rule, which reduces but does not eliminate this.
- The AI wrote `process.env.X ?? default`, which treats an empty value as set. Fixed to `||`. (Found by reading the code while debugging; it was not the cause of the 502 above.)
