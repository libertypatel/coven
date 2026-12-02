import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { EventEmitter } from '../event-emitter';
import { EventLog } from '../event-log';
import type { AgentThinkingEvent, AgentMessageEvent, CovenEvent, EventCallback } from '../types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeEmitter() {
  const log = new EventLog();
  return { emitter: new EventEmitter(log), log };
}

function thinkingEvent(agentId = 'Alice'): AgentThinkingEvent {
  return {
    type: 'agent-thinking',
    timestamp: new Date().toISOString(),
    payload: { agentId },
  };
}

function messageEvent(agentId = 'Alice', content = 'hello'): AgentMessageEvent {
  return {
    type: 'agent-message',
    timestamp: new Date().toISOString(),
    payload: { agentId, content },
  };
}

// ---------------------------------------------------------------------------
// Unit tests (Requirements 6.1–6.5, 7.7)
// ---------------------------------------------------------------------------

describe('EventEmitter – unit tests', () => {
  it('invokes typed callback when matching event is emitted', () => {
    const { emitter } = makeEmitter();
    const cb = vi.fn();
    emitter.on('agent-thinking', cb);
    const ev = thinkingEvent();
    emitter._emit(ev);
    expect(cb).toHaveBeenCalledOnce();
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ type: 'agent-thinking' }));
  });

  it('does not invoke typed callback for a different event type', () => {
    const { emitter } = makeEmitter();
    const cb = vi.fn();
    emitter.on('agent-message', cb);
    emitter._emit(thinkingEvent());
    expect(cb).not.toHaveBeenCalled();
  });

  it('invokes catch-all callback for every event type', () => {
    const { emitter } = makeEmitter();
    const cb = vi.fn();
    emitter.on('*', cb);
    emitter._emit(thinkingEvent());
    emitter._emit(messageEvent());
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('invokes typed callbacks before catch-all callbacks', () => {
    const { emitter } = makeEmitter();
    const order: string[] = [];
    emitter.on('agent-thinking', () => order.push('typed'));
    emitter.on('*', () => order.push('catch-all'));
    emitter._emit(thinkingEvent());
    expect(order).toEqual(['typed', 'catch-all']);
  });

  it('removes callback via off() — no longer invoked after removal', () => {
    const { emitter } = makeEmitter();
    const cb = vi.fn();
    emitter.on('agent-thinking', cb);
    emitter.off('agent-thinking', cb);
    emitter._emit(thinkingEvent());
    expect(cb).not.toHaveBeenCalled();
  });

  it('off() is a no-op when callback is not registered', () => {
    const { emitter } = makeEmitter();
    expect(() => emitter.off('agent-thinking', vi.fn())).not.toThrow();
  });

  it('deduplicates identical (eventType, callback) registrations', () => {
    const { emitter } = makeEmitter();
    const cb = vi.fn();
    emitter.on('agent-thinking', cb);
    emitter.on('agent-thinking', cb); // duplicate
    emitter.on('agent-thinking', cb); // duplicate again
    emitter._emit(thinkingEvent());
    expect(cb).toHaveBeenCalledOnce();
  });

  it('callback error isolation — remaining callbacks still fire after one throws', () => {
    const { emitter } = makeEmitter();
    const good = vi.fn();
    const bad: EventCallback = () => { throw new Error('bad callback'); };
    emitter.on('agent-thinking', bad);
    emitter.on('agent-thinking', good);
    emitter._emit(thinkingEvent());
    expect(good).toHaveBeenCalledOnce();
  });

  it('emits an error event when a callback throws', () => {
    const { emitter } = makeEmitter();
    const errorCb = vi.fn();
    emitter.on('error', errorCb);
    emitter.on('agent-thinking', () => { throw new Error('oops'); });
    emitter._emit(thinkingEvent());
    expect(errorCb).toHaveBeenCalledOnce();
    expect(errorCb.mock.calls[0][0]).toMatchObject({ type: 'error' });
  });

  it('appends events to the EventLog before invoking subscribers', () => {
    const { emitter, log } = makeEmitter();
    let logLengthDuringCallback = -1;
    emitter.on('agent-thinking', () => {
      logLengthDuringCallback = log.getAll().length;
    });
    emitter._emit(thinkingEvent());
    expect(logLengthDuringCallback).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests (Requirements 6.1, 6.5)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 10: Subscriber deduplication
describe('EventEmitter – Property 10: subscriber deduplication', () => {
  it('registering the same (eventType, callback) pair N times results in exactly one invocation', () => {
    // Validates: Requirements 6.1
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        (registrations) => {
          const { emitter } = makeEmitter();
          let count = 0;
          const cb: EventCallback = () => { count++; };
          for (let i = 0; i < registrations; i++) {
            emitter.on('agent-thinking', cb);
          }
          emitter._emit(thinkingEvent());
          expect(count).toBe(1);
        }
      )
    );
  });
});

// Feature: coven-core-framework, Property 11: Callback error isolation
describe('EventEmitter – Property 11: callback error isolation', () => {
  it('when one callback throws, all remaining callbacks still receive the event', () => {
    // Validates: Requirements 6.5
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 5 }),
        (goodCount, badIndex) => {
          const { emitter } = makeEmitter();
          let goodCalled = 0;
          const bad: EventCallback = () => { throw new Error('deliberate failure'); };

          // Register the bad callback at a specific position
          for (let i = 0; i < goodCount; i++) {
            if (i === badIndex % (goodCount + 1)) {
              emitter.on('agent-thinking', bad);
            }
            const good: EventCallback = () => { goodCalled++; };
            emitter.on('agent-thinking', good);
          }

          emitter._emit(thinkingEvent());
          expect(goodCalled).toBe(goodCount);
        }
      )
    );
  });
});
