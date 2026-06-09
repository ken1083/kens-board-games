import { describe, it, expect } from 'vitest';
import battleLine from '@games/battle-line/backend/engine.js';
import { replayScenario } from './engineRunner.js';

const seats = [{ name: 'A' }, { name: 'B' }];
const ids = ['p1', 'p2'];

describe('replayScenario', () => {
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
