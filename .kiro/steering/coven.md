---
inclusion: always
---

# Coven project rules

## What we are building
Coven is a small TypeScript framework for multi-agent AI where fixes have to prove themselves.
Agents have roles, take turns, share memory and vote. Every agent step is emitted as an event
so it can be shown live and replayed later.

Two apps are built on it (Kiroween 2026, Skeleton Crew category):
1. The Haunted House: shows a code project as a mansion; bugs are ghosts. Agents diagnose,
   propose a fix, and verify it by running tests. A ghost is only banished when tests pass.
2. The Haunting: a short AI-run escape room with a game master, a ghost and a puzzle checker.

## Repo layout (npm workspaces)
- packages/coven: the framework (no UI code here)
- apps/haunted-house: app 1
- apps/haunting: app 2
Each app has its own folder. Never put app code inside packages/coven.

## Tech stack
- TypeScript everywhere, strict mode on
- Node.js for servers; Express for small APIs; Server-Sent Events for live agent events
- React + Vite for front ends
- Vitest for tests; fast-check for property-based tests
- LLM calls go through one provider module that uses an OpenAI-compatible API,
  configured by environment variables (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL)

## Coding rules
- Keep it small and readable; this is a hackathon with a hard deadline (Dec 4)
- Every framework module gets unit tests
- Never hardcode API keys; read them from .env, which is never committed
- Prefer simple working code over clever code
- Spooky theme in UI and copy, but clear, plain labels for anything functional