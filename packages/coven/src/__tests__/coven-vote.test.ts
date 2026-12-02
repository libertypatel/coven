import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Coven } from '../coven';
import { Agent } from '../agent';
import { MockProvider } from '../mock-provider';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAgent(name: string, response: string): Agent {
  return new Agent(name, 'voter', new MockProvider([response]));
}

function makeFailingAgent(name: string): Agent {
  return new Agent(name, 'voter', new MockProvider([])); // empty → QueueExhaustedError
}

// ---------------------------------------------------------------------------
// Unit tests for vote() (Requirements 4.1–4.8, 7.5)
// ---------------------------------------------------------------------------

describe('Coven.vote() – unit tests', () => {
  it('returns approved when majority votes approve', async () => {
    const agents = [
      makeAgent('A', 'I approve this'),
      makeAgent('B', 'I approve too'),
      makeAgent('C', 'I reject this'),
    ];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('some proposal');
    expect(result.decision).toBe('approved');
    expect(result.votes).toHaveLength(3);
  });

  it('returns rejected when majority votes reject', async () => {
    const agents = [
      makeAgent('A', 'I approve'),
      makeAgent('B', 'I reject'),
      makeAgent('C', 'I reject'),
    ];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('some proposal');
    expect(result.decision).toBe('rejected');
  });

  it('returns rejected on a tie vote', async () => {
    const agents = [
      makeAgent('A', 'I approve'),
      makeAgent('B', 'I reject'),
    ];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('tied proposal');
    expect(result.decision).toBe('rejected');
  });

  it('case-insensitive approve detection', async () => {
    const agents = [
      makeAgent('A', 'APPROVE'),
      makeAgent('B', 'Approve please'),
    ];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('proposal');
    expect(result.decision).toBe('approved');
  });

  it('throws immediately for null/undefined/empty proposal without calling agents', async () => {
    const provider = new MockProvider(['approve']);
    const callSpy: string[] = [];
    const spyAgent = new Agent('A', 'role', {
      chat: async (sys, msgs) => {
        callSpy.push('called');
        return 'approve';
      },
    });
    const coven = new Coven([spyAgent], 'task');

    await expect(coven.vote('')).rejects.toThrow();
    await expect(coven.vote('   ')).rejects.toThrow();
    expect(callSpy).toHaveLength(0);
  });

  it('counts agent error as reject and continues collecting other votes', async () => {
    const agents = [
      makeFailingAgent('Fail'),  // will throw → reject
      makeAgent('Good', 'I approve'),
      makeAgent('Good2', 'I approve'),
    ];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('proposal');

    // Fail counts as reject: 2 approve, 1 reject → approved
    expect(result.decision).toBe('approved');
    expect(result.votes[0].decision).toBe('reject'); // the failing agent
  });

  it('emits vote-cast event for each agent', async () => {
    const agents = [makeAgent('A', 'approve'), makeAgent('B', 'reject')];
    const coven = new Coven(agents, 'task');
    const castEvents: string[] = [];
    coven.on('vote-cast', (ev) => {
      if (ev.type === 'vote-cast') castEvents.push(ev.payload.agentId);
    });
    await coven.vote('proposal');
    expect(castEvents).toEqual(['A', 'B']);
  });

  it('emits vote-result event at the end', async () => {
    const coven = new Coven([makeAgent('A', 'approve')], 'task');
    let resultEvent: any = null;
    coven.on('vote-result', (ev) => { resultEvent = ev; });
    const result = await coven.vote('proposal');
    expect(resultEvent).not.toBeNull();
    expect(resultEvent.payload.decision).toBe(result.decision);
  });

  it('individual votes are reflected in the returned VoteResult', async () => {
    const agents = [makeAgent('A', 'approve'), makeAgent('B', 'nope, reject')];
    const coven = new Coven(agents, 'task');
    const result = await coven.vote('proposal');
    const voteMap = Object.fromEntries(result.votes.map((v) => [v.agentId, v.decision]));
    expect(voteMap['A']).toBe('approve');
    expect(voteMap['B']).toBe('reject');
  });
});

// ---------------------------------------------------------------------------
// Property-based tests for vote() (Requirements 4.1–4.4, 4.8)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 6: Vote majority decision
describe('Coven.vote() – Property 6: majority decision', () => {
  it('returns approved iff strictly more than half the votes are approve', async () => {
    // Validates: Requirements 4.1, 4.2, 4.3, 4.4
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 1 }),
        async (approvals) => {
          const agents = approvals.map((approve, i) =>
            makeAgent(`A${i}`, approve ? 'I approve the proposal' : 'I reject the proposal')
          );
          const coven = new Coven(agents, 'task');
          const result = await coven.vote('some proposal');
          const approveCount = approvals.filter(Boolean).length;
          const expectedDecision = approveCount > approvals.length / 2 ? 'approved' : 'rejected';
          expect(result.decision).toBe(expectedDecision);
        }
      )
    );
  });
});

// Feature: coven-core-framework, Property 7: Vote agent-failure counts as reject
describe('Coven.vote() – Property 7: agent failure counts as reject', () => {
  it('throwing agents count as reject and remaining agents still vote', async () => {
    // Validates: Requirements 4.8
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 0, max: 4 }),
        async (failCount, approveCount) => {
          const agents: Agent[] = [];
          for (let i = 0; i < failCount; i++) {
            agents.push(makeFailingAgent(`Fail${i}`));
          }
          for (let i = 0; i < approveCount; i++) {
            agents.push(makeAgent(`Approve${i}`, 'I approve'));
          }

          if (agents.length === 0) return; // skip degenerate case

          const coven = new Coven(agents, 'task');
          const result = await coven.vote('proposal');

          // All failing agents should be counted as reject
          const failingVotes = result.votes.slice(0, failCount);
          for (const v of failingVotes) {
            expect(v.decision).toBe('reject');
          }

          // The total number of votes equals total agent count
          expect(result.votes).toHaveLength(agents.length);

          // Decision is consistent with the counts
          const totalApprove = result.votes.filter((v) => v.decision === 'approve').length;
          const expectedDecision =
            totalApprove > result.votes.length / 2 ? 'approved' : 'rejected';
          expect(result.decision).toBe(expectedDecision);
        }
      )
    );
  });
});
