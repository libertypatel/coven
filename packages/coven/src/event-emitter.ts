import { CovenEvent, ErrorEvent, EventCallback, EventType } from './types';
import { EventLog } from './event-log';

/**
 * Manages event subscriptions and drives the EventLog. Used internally by
 * the Coven class.
 *
 * Subscription model:
 *   - `on(eventType, callback)` registers a callback for a specific event type
 *     or for all events (eventType = '*'). Registering the same (type, callback)
 *     pair more than once is a no-op — the Set deduplicates automatically.
 *   - `off(eventType, callback)` removes a registration; no-op if not present.
 *
 * Emission model (`_emit`):
 *   1. Append a deep copy of the event to the EventLog.
 *   2. Invoke all callbacks registered for `event.type` in insertion order.
 *   3. Invoke all catch-all ('*') callbacks in insertion order.
 *   4. If any callback throws, catch the error, emit a synthetic ErrorEvent
 *      (skipping the failing callback so there is no recursion), and continue
 *      with the remaining callbacks.
 */
export class EventEmitter {
  private readonly _log: EventLog;

  /**
   * Subscriptions keyed by eventType string (including '*' for catch-all).
   * Each value is a Set that preserves insertion order and deduplicates.
   */
  private readonly _subs: Map<string, Set<EventCallback>>;

  constructor(log: EventLog) {
    this._log = log;
    this._subs = new Map();
  }

  /** Returns the EventLog instance used by this emitter. */
  get log(): EventLog {
    return this._log;
  }

  /**
   * Registers `callback` to receive events of `eventType` (or all events when
   * eventType is '*'). Duplicate registrations for the same pair are no-ops.
   */
  on(eventType: EventType | '*', callback: EventCallback): void {
    let callbacks = this._subs.get(eventType);
    if (!callbacks) {
      callbacks = new Set();
      this._subs.set(eventType, callbacks);
    }
    callbacks.add(callback);
  }

  /**
   * Removes `callback` from the subscription for `eventType`. No-op if the
   * callback is not currently registered for that type.
   */
  off(eventType: EventType | '*', callback: EventCallback): void {
    const callbacks = this._subs.get(eventType);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  /**
   * Core emission routine called by Coven for every framework step.
   *
   * Execution order:
   *   1. Append event to the EventLog (always happens first).
   *   2. Fire typed callbacks (`event.type`) in insertion order.
   *   3. Fire catch-all ('*') callbacks in insertion order.
   *
   * If a callback throws, the error is caught and a synthetic ErrorEvent is
   * emitted directly (bypassing the failing callback to prevent recursion),
   * then remaining callbacks continue as normal.
   */
  _emit(event: CovenEvent): void {
    // 1. Persist the event before notifying any subscriber.
    this._log.append(event);

    // Collect the two ordered callback groups up front so mutations to _subs
    // during emission (e.g. a callback calling on/off) don't affect this run.
    const typedCallbacks = this._subs.has(event.type)
      ? [...(this._subs.get(event.type) as Set<EventCallback>)]
      : [];

    const catchAllCallbacks = this._subs.has('*')
      ? [...(this._subs.get('*') as Set<EventCallback>)]
      : [];

    // 2. Invoke typed callbacks.
    for (const cb of typedCallbacks) {
      this._invokeCallback(cb, event);
    }

    // 3. Invoke catch-all callbacks.
    for (const cb of catchAllCallbacks) {
      this._invokeCallback(cb, event);
    }
  }

  /**
   * Calls `callback(event)` and, if it throws, emits a synthetic ErrorEvent
   * without invoking the failing callback again (skips it in the synthetic
   * emission to prevent infinite recursion).
   */
  private _invokeCallback(callback: EventCallback, event: CovenEvent): void {
    try {
      callback(event);
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : String(err);

      const errorEvent: ErrorEvent = {
        type: 'error',
        timestamp: new Date().toISOString(),
        payload: {
          agentId: 'system',
          message: errorMessage,
        },
      };

      // Persist the error event in the log.
      this._log.append(errorEvent);

      // Notify typed 'error' callbacks — but skip the failing callback itself
      // to avoid recursion if it's registered for 'error'.
      const errorCallbacks = this._subs.has('error')
        ? [...(this._subs.get('error') as Set<EventCallback>)]
        : [];

      const catchAllCallbacks = this._subs.has('*')
        ? [...(this._subs.get('*') as Set<EventCallback>)]
        : [];

      for (const cb of errorCallbacks) {
        if (cb === callback) continue; // skip the failing callback
        try {
          cb(errorEvent);
        } catch {
          // Swallow errors from error-event callbacks to avoid cascading.
        }
      }

      for (const cb of catchAllCallbacks) {
        if (cb === callback) continue; // skip the failing callback
        try {
          cb(errorEvent);
        } catch {
          // Swallow errors from error-event callbacks to avoid cascading.
        }
      }
    }
  }
}
