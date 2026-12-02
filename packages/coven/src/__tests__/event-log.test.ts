import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { EventLog } from '../event-log';
import type { AgentThinkingEvent, AgentMessageEvent, CovenEvent } from '../types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeThinkingEvent(agentId: string): AgentThinkingEvent {
  return {
    type: 'agent-thinking',
    timestamp: new Date().toISOString(),
    payload: { agentId },
  };
}

function makeMessageEvent(agentId: string, content: string): AgentMessageEvent {
  return {
    type: 'agent-message',
    timestamp: new Date().toISOString(),
    payload: { agentId, content },
  };
}

// ---------------------------------------------------------------------------
// Unit tests (Requirements 5.3, 5.4, 5.5, 7.6)
// ---------------------------------------------------------------------------

describe('EventLog – unit tests', () => {
  it('stores events in emission order', () => {
    const log = new EventLog();
    const e1 = makeThinkingEvent('Alice');
    const e2 = makeMessageEvent('Alice', 'hello');
    log.append(e1);
    log.append(e2);
    const events = log.getAll();
    expect(events[0].type).toBe('agent-thinking');
    expect(events[1].type).toBe('agent-message');
  });

  it('returns a new array instance on each getAll() call', () => {
    const log = new EventLog();
    log.append(makeThinkingEvent('Alice'));
    const a = log.getAll();
    const b = log.getAll();
    expect(a).not.toBe(b);
  });

  it('adding to the returned array does not change the internal log', () => {
    const log = new EventLog();
    log.append(makeThinkingEvent('Alice'));
    const snapshot = log.getAll();
    snapshot.push(makeThinkingEvent('Bob')); // mutate snapshot
    expect(log.getAll()).toHaveLength(1);
  });

  it('mutating a returned event element does not affect the internal log', () => {
    const log = new EventLog();
    const ev = makeThinkingEvent('Alice');
    log.append(ev);
    const [returned] = log.getAll();
    // Mutate the returned copy
    (returned as any).payload.agentId = 'MUTATED';
    // Internal log should still have the original value
    expect(log.getAll()[0].payload.agentId).toBe('Alice');
  });

  it('mutating the original event after append does not affect the stored copy', () => {
    const log = new EventLog();
    const ev = makeThinkingEvent('Alice');
    log.append(ev);
    ev.payload.agentId = 'MUTATED_AFTER';
    expect(log.getAll()[0].payload.agentId).toBe('Alice');
  });

  it('records correct event types', () => {
    const log = new EventLog();
    log.append(makeThinkingEvent('A'));
    log.append(makeMessageEvent('A', 'content'));
    const [t, m] = log.getAll();
    expect(t.type).toBe('agent-thinking');
    expect(m.type).toBe('agent-message');
  });

  it('returns empty array when no events have been appended', () => {
    const log = new EventLog();
    expect(log.getAll()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Property-based test (Requirements 5.3, 5.4, 5.5)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 8: EventLog immutability
describe('EventLog – Property 8: immutability', () => {
  it('mutating returned array/elements never alters the internal log', () => {
    // Validates: Requirements 5.3, 5.4, 5.5
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 10 }),
        (agentIds) => {
          const log = new EventLog();
          for (const id of agentIds) {
            log.append(makeThinkingEvent(id));
          }

          const snapshot = log.getAll();

          // Mutate the snapshot array itself
          snapshot.push(makeThinkingEvent('INJECTED'));
          // Mutate an element in the snapshot
          (snapshot[0] as any).payload.agentId = 'MUTATED';

          // The internal log must be unchanged
          const after = log.getAll();
          expect(after).toHaveLength(agentIds.length);
          expect(after[0].payload.agentId).toBe(agentIds[0]);
        }
      )
    );
  });
});
