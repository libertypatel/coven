import { CovenEvent } from './types';

/**
 * Stores every CovenEvent emitted during a session in insertion order.
 * All stored events are deep-copied on write and on read to ensure the
 * internal log cannot be mutated by callers.
 */
export class EventLog {
  private readonly _events: CovenEvent[] = [];

  /**
   * Deep-copies `event` and appends it to the internal log.
   */
  append(event: CovenEvent): void {
    this._events.push(structuredClone(event));
  }

  /**
   * Returns a new array containing deep copies of every stored event in
   * emission order. Mutating the returned array or any of its elements
   * does not affect the internal log.
   */
  getAll(): CovenEvent[] {
    return this._events.map((e) => structuredClone(e));
  }
}
