/**
 * Task 11.1: full exorcism workflow against the REAL Scanner Server
 * (child process, no LLM_API_KEY => MockProvider), real vitest runner and real
 * sample-project files. Mutates sample-project/src and restores it afterwards.
 *
 * Excluded from the default suite; run with `npm run test:integration`.
 *
 * Validates: Requirements 7.3
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, execFileSync, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, '../../../../..');
const SAMPLE = path.join(REPO_ROOT, 'apps/haunted-house/sample-project');
const SRC = path.join(SAMPLE, 'src');
const FILES = ['utility1.ts', 'utility2.ts', 'utility3.ts', 'utility4.ts', 'utility5.ts', 'utility6.ts'];
const GHOSTS = ['utility3.ts', 'utility5.ts', 'utility6.ts'];
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;

const sha = (p: string) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

/**
 * Snapshot of src/ taken before the run. We restore from this snapshot rather
 * than from .original-buggy because .original-buggy/utility5.ts does not match
 * the committed src/utility5.ts (restoring from it would leave git dirty).
 */
const snapshot = new Map<string, { content: Buffer; hash: string }>();

function takeSnapshot(): void {
  for (const f of FILES) {
    const content = fs.readFileSync(path.join(SRC, f));
    snapshot.set(f, { content, hash: crypto.createHash('sha256').update(content).digest('hex') });
  }
}

function restoreAndVerify(): void {
  const mismatched: string[] = [];
  for (const [f, { content, hash }] of snapshot) {
    fs.writeFileSync(path.join(SRC, f), content);
    if (sha(path.join(SRC, f)) !== hash) mismatched.push(f);
  }
  if (mismatched.length) throw new Error(`SHA-256 mismatch after restore: ${mismatched.join(', ')}`);
}

let server: ChildProcess;
let output = '';

function sampleTests(file: string): { ok: boolean; out: string } {
  try {
    const out = execFileSync('npx', ['vitest', 'run', `src/__tests__/${file.replace('.ts', '.test.ts')}`], {
      cwd: SAMPLE,
      encoding: 'utf-8',
      stdio: 'pipe',
    });
    return { ok: true, out };
  } catch (e: any) {
    return { ok: false, out: String(e.stdout ?? '') + String(e.stderr ?? '') };
  }
}

/** Opens an SSE connection and collects parsed messages until the stream ends. */
function openSse(file: string) {
  const messages: { event: string; data: any }[] = [];
  let ready!: () => void;
  const connected = new Promise<void>((r) => (ready = r));
  const finished = new Promise<void>((resolve, reject) => {
    const req = http.get(`${BASE}/exorcise/${file}/events`, (res) => {
      ready();
      let buf = '';
      res.setEncoding('utf-8');
      res.on('data', (chunk: string) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
          const data = /^data: (.*)$/m.exec(block)?.[1];
          if (data) messages.push({ event: ev, data: JSON.parse(data) });
        }
      });
      res.on('end', resolve);
      res.on('close', resolve);
    });
    req.on('error', reject);
  });
  return { messages, connected, finished };
}

async function waitForHealth(): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not start. Output:\n${output}`);
}

describe('Full exorcism workflow with MockProvider (real server, real files)', () => {
  beforeAll(async () => {
    takeSnapshot();
    const env = { ...process.env, SCANNER_PORT: String(PORT) } as NodeJS.ProcessEnv;
    delete env.LLM_API_KEY;
    // Same launcher as the server's `npm start` script (vite-node), run from the repo root.
    server = spawn(path.join(REPO_ROOT, 'node_modules/.bin/vite-node'), ['apps/haunted-house/server/index.ts'], {
      cwd: REPO_ROOT,
      env,
    });
    server.stdout?.on('data', (d) => (output += d));
    server.stderr?.on('data', (d) => (output += d));
    await waitForHealth();
  }, 90_000);

  afterAll(() => {
    try {
      server?.kill('SIGTERM');
    } finally {
      restoreAndVerify();
    }
  }, 60_000);

  it('starts with MockProvider', () => {
    expect(output).toContain('MockProvider');
    expect(output).not.toContain('LLMProvider');
    // The provider choice is logged exactly once.
    expect(output.match(/Using \w+Provider for LLM calls/g)).toHaveLength(1);
  });

  it('GET /rooms shows exactly the 3 ghosts', async () => {
    const rooms = (await (await fetch(`${BASE}/rooms`)).json()) as any[];
    expect(rooms.filter((r) => r.hasGhost).map((r) => r.filename).sort()).toEqual(GHOSTS);
  }, 120_000);

  for (const file of GHOSTS) {
    it(`exorcises ${file}: approved, fixed on disk, tests pass, ghost gone, log + SSE`, async () => {
      const buggyHash = snapshot.get(file)!.hash;
      const sse = openSse(file);
      await sse.connected;

      const res = await fetch(`${BASE}/exorcise/${file}`, { method: 'POST' });
      expect(res.status, `server output:\n${output}`).toBe(200);
      expect(await res.json()).toEqual({ status: 'approved', hasGhost: false });

      await Promise.race([
        sse.finished,
        new Promise((_, rej) => setTimeout(() => rej(new Error('SSE stream did not close')), 15_000)),
      ]);
      expect(sse.messages.length).toBeGreaterThan(1);
      expect(sse.messages.some((m) => m.event === 'message' && m.data.type === 'vote-cast')).toBe(true);
      const done = sse.messages.find((m) => m.event === 'done');
      expect(done?.data).toEqual({ hasGhost: false });

      // The real file was overwritten with the fix.
      expect(sha(path.join(SRC, file))).not.toBe(buggyHash);
      const t = sampleTests(file);
      expect(t.ok, t.out).toBe(true);

      const rooms = (await (await fetch(`${BASE}/rooms`)).json()) as any[];
      expect(rooms.find((r) => r.filename === file).hasGhost).toBe(false);

      const logRes = await fetch(`${BASE}/exorcise/${file}/log`);
      expect(logRes.status).toBe(200);
      const log = (await logRes.json()) as any[];
      expect(log.length).toBeGreaterThan(0);
      expect(log.some((e) => e.type === 'vote-cast')).toBe(true);
      expect(log.some((e) => e.type === 'vote-result')).toBe(true);
    }, 180_000);
  }

  it('after all exorcisms no ghosts remain', async () => {
    const rooms = (await (await fetch(`${BASE}/rooms`)).json()) as any[];
    expect(rooms.some((r) => r.hasGhost)).toBe(false);
  }, 120_000);
});
