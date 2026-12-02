import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Coven } from '../coven';
import { Agent } from '../agent';
import { MockProvider } from '../mock-provider';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAgent(name: string, responses: string[]): Agent {
  return new Agent(name, `Role of ${name}`, new MockProvider(responses));
}

// ---------------------------------------------------------------------------
// Unit tests for run() (Requirements 3.1–3.8, 7.4)
// ---------------------------------------------------------------------------

describe('Coven.run() – unit tests', () => {
  it('invokes each agent once per turn in registration order', async () => {
    const order: string[] = [];
    const makeTrackedAgent = (name: string, response: string) => {
      const provider = new MockProvider([response, response, response]);
      return new Agent(name, 'role', provider);
    };

    // We'll use a catch-all event listener to track order
    const alice = makeTrackedAgent('Alice', 'Alice reply');
    const bob = makeTrackedAgent('Bob', 'Bob reply');
    const coven = new Coven([alice, bob], 'task');

    coven.on('agent-message', (ev) => {
      order.push(ev.payload.agentId);
    });

    await coven.run(2);
    expect(order).toEqual(['Alice', 'Bob', 'Alice', 'Bob']);
  });

  it('accumulates responses in SharedMemory in correct order', async () => {
    const alice = makeAgent('Alice', ['A1', 'A2']);
    const bob = makeAgent('Bob', ['B1', 'B2']);
    const coven = new Coven([alice, bob], 'initial task');

    const result = await coven.run(2);

    // Initial task message + 4 agent responses = 5 entries
    expect(result).toHaveLength(5);
    expect(result[0]).toEqual({ role: 'user', content: 'initial task' });
    expect(result[1]).toEqual({ role: 'Alice', content: 'A1' });
    expect(result[2]).toEqual({ role: 'Bob', content: 'B1' });
    expect(result[3]).toEqual({ role: 'Alice', content: 'A2' });
    expect(result[4]).toEqual({ role: 'Bob', content: 'B2' });
  });

  it('throws for turns = 0', async () => {
    const coven = new Coven([makeAgent('Alice', [])], 'task');
    await expect(coven.run(0)).rejects.toThrow();
  });

  it('throws for negative turns', async () => {
    const coven = new Coven([makeAgent('Alice', [])], 'task');
    await expect(coven.run(-1)).rejects.toThrow();
  });

  it('throws for non-integer turns', async () => {
    const coven = new Coven([makeAgent('Alice', [])], 'task');
    await expect(coven.run(1.5)).rejects.toThrow();
  });

  it('throws when agents list is empty', () => {
    expect(() => new Coven([], 'task')).toThrow('Coven requires at least one agent');
  });

  it('propagates agent errors and emits an error event', async () => {
    const failProvider = new MockProvider([]); // empty queue → QueueExhaustedError
    const alice = new Agent('Alice', 'role', failProvider);
    const coven = new Coven([alice], 'task');

    const errors: string[] = [];
    coven.on('error', (ev) => {
      if (ev.type === 'error') errors.push(ev.payload.message);
    });

    await expect(coven.run(1)).rejects.toThrow();
    expect(errors.length).toBeGreaterThan(0);
  });

  it('emits agent-thinking before agent-message for each agent', async () => {
    const alice = makeAgent('Alice', ['reply']);
    const coven = new Coven([alice], 'task');
    const types: string[] = [];
    coven.on('*', (ev) => types.push(ev.type));

    await coven.run(1);
    expect(types).toEqual(['agent-thinking', 'agent-message']);
  });

  it('getLog() returns all emitted events', async () => {
    const alice = makeAgent('Alice', ['A1']);
    const coven = new Coven([alice], 'task');
    await coven.run(1);
    const log = coven.getLog();
    expect(log.some((e) => e.type === 'agent-thinking')).toBe(true);
    expect(log.some((e) => e.type === 'agent-message')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests for run() (Requirements 3.2–3.5, 5.1, 5.3)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 5: Coven run round-robin accumulation
describe('Coven.run() – Property 5: round-robin accumulation', () => {
  it('sharedMemory has exactly agents×turns entries appended after run(T)', async () => {
    // Validates: Requirements 3.2, 3.3, 3.4, 3.5
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 5 }),
        async (agentCount, turns) => {
          // Each agent needs `turns` responses
          const agents: Agent[] = [];
          for (let i = 0; i < agentCount; i++) {
            const responses = Array.from({ length: turns }, (_, t) => `agent${i}-turn${t}`);
            agents.push(new Agent(`Agent${i}`, 'role', new MockProvider(responses)));
          }
          const coven = new Coven(agents, 'task');
          const result = await coven.run(turns);
          // Initial task message + agentCount * turns appended messages
          expect(result).toHaveLength(1 + agentCount * turns);
        }
      )
    );
  });
});

// Feature: coven-core-framework, Property 9: EventLog emission order
describe('Coven.run() – Property 9: EventLog emission order', () => {
  it('events appear as agent-thinking, agent-message pairs per agent per turn', async () => {
    // Validates: Requirements 5.1, 5.3
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 4 }),
        async (agentCount, turns) => {
          const agents: Agent[] = [];
          for (let i = 0; i < agentCount; i++) {
            const responses = Array.from({ length: turns }, (_, t) => `r${i}${t}`);
            agents.push(new Agent(`A${i}`, 'role', new MockProvider(responses)));
          }
          const coven = new Coven(agents, 'task');
          await coven.run(turns);
          const log = coven.getLog();

          // Each (agent, turn) pair should produce thinking then message
          let idx = 0;
          for (let t = 0; t < turns; t++) {
            for (let a = 0; a < agentCount; a++) {
              expect(log[idx].type).toBe('agent-thinking');
              expect(log[idx].payload.agentId).toBe(`A${a}`);
              idx++;
              expect(log[idx].type).toBe('agent-message');
              expect(log[idx].payload.agentId).toBe(`A${a}`);
              idx++;
            }
          }
          expect(idx).toBe(log.length);
        }
      )
    );
  });
});
