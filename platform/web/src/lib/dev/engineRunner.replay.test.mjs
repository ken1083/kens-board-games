import { describe, it, expect } from 'vitest';
import battleLine from '@games/battle-line/backend/engine.js';
import noThanks from '@games/no-thanks/backend/engine.js';
import highSociety from '@games/high-society/backend/engine.js';
import { replayScenario } from './engineRunner.js';
import { assignIds, resolveScenarioMembers } from './devRegistry.js';

const seats = [{ name: 'A' }, { name: 'B' }];
const ids = ['p1', 'p2'];

describe('replayScenario', () => {
  it.each([3, 4])('runs a factory once for the selected %i-player roster and projects every frame', count => {
    const contexts = [];
    const template = { id: 'factory', seats: [...seats, { name: 'C' }, { name: 'D' }],
      playerCount: { min: 3, max: 4 }, seed: { rngSeed: 7, replay: {
        prepare: state => { state.currentPlayerIndex = 0; },
        actions: context => {
          contexts.push(context);
          return context.seats.map((_, seat) => ({ seat, type: 'PASS_CARD',
            payload: state => ({ roundId: state.roundId, actionSeq: state.actionSeq }),
          }));
        },
      } } };
    const scenario = resolveScenarioMembers(template, { players: count });
    const rosterIds = assignIds(count, { mode: 'view', seat: 0, myId: 'ME' });
    const { frames, finalState } = replayScenario(noThanks, scenario, { ids: rosterIds, viewerId: 'ME' });
    expect(contexts).toEqual([{ ids: rosterIds, seats: scenario.seats, seed: 7 }]);
    expect(contexts[0].seats.map(player => player.name)).toEqual(count === 3 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']);
    expect(contexts[0].ids).toEqual(count === 3 ? ['ME', 'dev-seat-1', 'dev-seat-2'] : ['ME', 'dev-seat-1', 'dev-seat-2', 'dev-seat-3']);
    expect(frames).toHaveLength(count + 1);
    expect(frames[0].currentPlayerIndex).toBe(0);
    expect(frames[0].currentCardChips).toBe(0);
    expect(finalState.currentCardChips).toBe(count);
    expect(finalState.actionSeq).toBe(count + 1);
    for (const frame of frames) {
      expect(frame.players).toHaveLength(count);
      expect(frame.players[0].chips).toEqual(expect.any(Number));
      expect(frame.players.slice(1).map(player => player.chips)).toEqual(Array(count - 1).fill('?'));
      expect(frame).not.toHaveProperty('deck');
    }
    const spectator = replayScenario(noThanks, scenario, { ids: rosterIds, viewerId: 'spectator' });
    for (const frame of spectator.frames) expect(frame.players.map(player => player.chips)).toEqual(Array(count).fill('?'));
    const raw = replayScenario(noThanks, scenario, { ids: rosterIds, viewerId: 'ME', redact: false });
    expect(raw.finalState.deck).toEqual(expect.any(Array));
    expect(raw.finalState.players[1].chips).toEqual(expect.any(Number));
    expect(contexts).toHaveLength(3);
  });

  it.each([[undefined, 7], [1, 1]])('passes the effective seed %s to the factory once', (seed, expected) => {
    const contexts = [];
    const scenario = { id: 'seed', seats, seed: { rngSeed: 7, replay: {
      settings: { mode: 'CLASSIC' }, actions: context => { contexts.push(context); return []; },
    } } };
    replayScenario(battleLine, scenario, { ids, viewerId: 'p1', seed });
    expect(contexts).toEqual([{ ids, seats, seed: expected }]);
  });

  it.each([false, true])('preserves action errors for factory actions (payload throws: %s)', throws => {
    const scenario = { id: 'factory-error', seats: [...seats, { name: 'C' }], seed: { replay: {
      prepare: state => { state.currentPlayerIndex = 0; },
      actions: () => [{ seat: 0, type: 'PASS_CARD', payload: throws ? () => { throw new Error('payload failed'); } : {} }],
    } } };
    expect(() => replayScenario(noThanks, scenario, { ids: [...ids, 'p3'], viewerId: 'p1' }))
      .toThrow(/scenario "factory-error" action #0 \(PASS_CARD\)/);
    if (throws) {
      expect(() => replayScenario(noThanks, scenario, { ids: [...ids, 'p3'], viewerId: 'p1' }))
        .toThrow(/threw: payload failed/);
    }
  });
  it('prepares a controlled starter before recording and replaying, while keeping player privacy', () => {
    const scenario = { id: 'controlled-starter', seats: [...seats, { name: 'C' }], seed: { rngSeed: 7, replay: {
      prepare: state => { state.starter = 1; state.active = 1; },
      actions: [{ seat: 1, type: 'PASS', payload: { actionSeq: 0 } }],
    } } };
    const { frames, finalState } = replayScenario(highSociety, scenario, { ids: [...ids, 'p3'], viewerId: 'p1' });
    expect(frames[0].active).toBe(1);
    expect(frames[0].starter).toBe(1);
    expect(finalState.actionSeq).toBe(1);
    expect(frames[0].players[1]).not.toHaveProperty('money');
    expect(finalState.players[1]).not.toHaveProperty('money');
  });

  it('resolves decision payloads from the current state for guarded No Thanks replays', () => {
    const scenario = { id: 'guarded', seats: [...seats, { name: 'C' }], seed: { rngSeed: 7, replay: {
      actions: [0, 1].map(() => ({ seat: 2, type: 'TAKE_CARD',
        payload: state => ({ roundId: state.roundId, actionSeq: state.actionSeq }),
      })),
    } } };
    const result = replayScenario(noThanks, scenario, { ids: ['p1', 'p2', 'p3'], viewerId: 'p3' });
    expect(result.frames).toHaveLength(3);
    expect(result.finalState.players[2].cards).toHaveLength(2);
    expect(result.finalState.actionSeq).toBe(3);
    const repeated = replayScenario(noThanks, scenario, { ids: ['p1', 'p2', 'p3'], viewerId: 'p3' });
    const { roundId: firstRound, ...first } = result.finalState;
    const { roundId: secondRound, ...second } = repeated.finalState;
    expect(firstRound).not.toBe(secondRound);
    expect(first).toEqual(second);
  });
  it('replays initialize-only scenario deterministically for a fixed seed', () => {
    const scenario = { id: 'init', seats, seed: { rngSeed: 7, replay: { settings: { mode: 'TACTICS' }, actions: [] } } };
    const a = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    const b = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(a.finalState).toEqual(b.finalState);
    expect(a.frames.length).toBe(1);
  });

  it('binds seats to ids in order', () => {
    const scenario = { id: 'ids', seats, seed: { rngSeed: 1, replay: { settings: { mode: 'CLASSIC' }, actions: [] } } };
    const { finalState } = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(finalState.players.p1).toBeTruthy();
    expect(finalState.players.p2).toBeTruthy();
  });

  it('supports a literal state factory', () => {
    const scenario = { id: 'lit', seats, seed: { state: ({ ids }) => ({ phase: 'FINISHED', winner: ids[0] }) } };
    const { finalState } = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' });
    expect(finalState.winner).toBe('p1');
  });

  it('redact:false returns the unredacted state (live seed); default redacts the opponent', () => {
    const scenario = { id: 'redact', seats, seed: { rngSeed: 3, replay: { settings: { mode: 'TACTICS' }, actions: [] } } };
    const redacted = replayScenario(battleLine, scenario, { ids, viewerId: 'p1' }).finalState;        // default redact:true
    const raw = replayScenario(battleLine, scenario, { ids, viewerId: 'p1', redact: false }).finalState;
    // Unredacted: opponent (p2) holds real troop cards.
    expect(raw.players.p2.hand.length).toBe(7);
    expect(raw.players.p2.hand[0]).toHaveProperty('suit');
    // Redaction actually changes the opponent's view, so the two differ.
    expect(JSON.stringify(redacted.players.p2.hand)).not.toEqual(JSON.stringify(raw.players.p2.hand));
  });

  it('throws with scenario context when seed has neither replay nor state', () => {
    const scenario = { id: 'bad', seats, seed: {} };
    expect(() => replayScenario(battleLine, scenario, { ids, viewerId: 'p1' }))
      .toThrow(/scenario "bad".*neither/);
  });
});
