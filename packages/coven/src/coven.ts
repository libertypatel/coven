import { Agent } from './agent';
import { EventLog } from './event-log';
import { EventEmitter } from './event-emitter';
import {
  Message,
  Vote,
  VoteResult,
  CovenEvent,
  EventType,
  EventCallback,
  AgentThinkingEvent,
  AgentMessageEvent,
  VoteCastEvent,
  VoteResultEvent,
  ErrorEvent,
} from './types';

/**
 * Team coordinator that runs a list of agents in round-robin order over a
 * shared message history. Emits typed events for every step.
 *
 * Tasks 7.4 and 7.7 will add `vote()`, `on()`, `off()`, and `getLog()`.
 */
export class Coven {
  private readonly _agents: Agent[];
  private readonly _task: string;
  private readonly _log: EventLog;
  private readonly _emitter: EventEmitter;

  constructor(agents: Agent[], task: string) {
    if (agents.length === 0) {
      throw new Error('Coven requires at least one agent');
    }

    this._agents = agents;
    this._task = task;
    this._log = new EventLog();
    this._emitter = new EventEmitter(this._log);
  }

  /**
   * Runs `turns` rounds of the coven, invoking each agent in registration
   * order on every round.
   *
   * Before each agent responds, an `agent-thinking` event is emitted.
   * After a successful response, an `agent-message` event is emitted and the
   * response is appended to sharedMemory.
   * If an agent throws, an `error` event is emitted and the error re-thrown.
   *
   * @returns The final sharedMemory list after all turns complete.
   */
  async run(turns: number): Promise<Message[]> {
    if (!Number.isInteger(turns) || turns < 1) {
      throw new Error(
        'turns must be a positive integer'
      );
    }

    // SharedMemory begins with the initial task as a user message.
    const sharedMemory: Message[] = [
      { role: 'user', content: this._task },
    ];

    for (let turn = 0; turn < turns; turn++) {
      for (const agent of this._agents) {
        // 1. Emit agent-thinking before calling the agent.
        const thinkingEvent: AgentThinkingEvent = {
          type: 'agent-thinking',
          timestamp: new Date().toISOString(),
          payload: { agentId: agent.name },
        };
        this._emitter._emit(thinkingEvent);

        let response: string;
        try {
          response = await agent.respond(sharedMemory);
        } catch (err: unknown) {
          // 2a. On error: emit error event, then re-throw.
          const message =
            err instanceof Error ? err.message : String(err);

          const errorEvent: ErrorEvent = {
            type: 'error',
            timestamp: new Date().toISOString(),
            payload: { agentId: agent.name, message },
          };
          this._emitter._emit(errorEvent);

          throw err;
        }

        // 2b. On success: emit agent-message, append to sharedMemory.
        const messageEvent: AgentMessageEvent = {
          type: 'agent-message',
          timestamp: new Date().toISOString(),
          payload: { agentId: agent.name, content: response },
        };
        this._emitter._emit(messageEvent);

        sharedMemory.push({ role: agent.name, content: response });
      }
    }

    return sharedMemory;
  }

  /**
   * Asks every agent to vote on `proposal`. Each agent receives the proposal
   * as a single user message. A response containing "approve" (case-insensitive)
   * is counted as approve; any other response or a thrown error counts as reject.
   *
   * The vote is `approved` if strictly more than half of the votes are approve;
   * `rejected` otherwise (including ties).
   *
   * Requirements: 4.1–4.8
   */
  async vote(proposal: string): Promise<VoteResult> {
    // Requirement 4.7 — reject immediately for null, undefined, or empty proposal.
    if (proposal == null || proposal.trim().length === 0) {
      throw new Error('proposal must be a non-empty string');
    }

    const proposalMessages: Message[] = [{ role: 'user', content: proposal }];
    const votes: Vote[] = [];

    for (const agent of this._agents) {
      let decision: 'approve' | 'reject';

      try {
        // Requirement 4.1 — call respond() with the proposal.
        const response = await agent.respond(proposalMessages);
        // Requirement 4.2 — parse response for "approve" (case-insensitive substring).
        decision = response.toLowerCase().includes('approve') ? 'approve' : 'reject';
      } catch {
        // Requirement 4.8 — a thrown error counts as reject; do not re-throw.
        decision = 'reject';
      }

      votes.push({ agentId: agent.name, decision });

      // Requirement 4.5 — emit vote-cast event per agent.
      const voteCastEvent: VoteCastEvent = {
        type: 'vote-cast',
        timestamp: new Date().toISOString(),
        payload: { agentId: agent.name, vote: decision },
      };
      this._emitter._emit(voteCastEvent);
    }

    // Requirement 4.3 — approved only if strictly more than half are approve.
    const approveCount = votes.filter((v) => v.decision === 'approve').length;
    const finalDecision: 'approved' | 'rejected' =
      approveCount > votes.length / 2 ? 'approved' : 'rejected';

    const result: VoteResult = { decision: finalDecision, votes };

    // Requirement 4.6 — emit vote-result event.
    const voteResultEvent: VoteResultEvent = {
      type: 'vote-result',
      timestamp: new Date().toISOString(),
      payload: { agentId: 'system', decision: finalDecision, votes },
    };
    this._emitter._emit(voteResultEvent);

    // Requirement 4.4 — return the VoteResult.
    return result;
  }

  /**
   * Subscribes `callback` to events of `eventType` (or all events when
   * eventType is '*'). Duplicate (type, callback) pairs are no-ops.
   *
   * Requirements: 5.6, 6.1, 6.2
   */
  on(eventType: EventType | '*', callback: EventCallback): void {
    this._emitter.on(eventType, callback);
  }

  /**
   * Removes `callback` from the subscription for `eventType`. No-op if the
   * callback is not registered for that type.
   *
   * Requirements: 6.4
   */
  off(eventType: EventType | '*', callback: EventCallback): void {
    this._emitter.off(eventType, callback);
  }

  /**
   * Returns an immutable snapshot of all events emitted in this session, in
   * emission order.
   *
   * Requirements: 5.4, 5.5
   */
  getLog(): CovenEvent[] {
    return this._emitter.log.getAll();
  }
}
