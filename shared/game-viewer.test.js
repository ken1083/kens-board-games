import { expect, it } from 'vitest';
import { getGameViewer } from './game-viewer.js';

it('keeps missing state or identity pending rather than calling it a spectator', () => {
    expect(getGameViewer(null, 'viewer')).toEqual({ role: 'pending', player: null });
    expect(getGameViewer({ players: [] }, null).role).toBe('pending');
});

it('uses engine participants, independently of room seats or host privileges', () => {
    const player = { id: 'p1', name: 'Ken' };
    expect(getGameViewer({ players: [player] }, 'p1')).toEqual({ role: 'participant', player });
    expect(getGameViewer({ players: [player], hostId: 'host' }, 'host'))
        .toEqual({ role: 'spectator', player: null });
});

it('also supports the player-id map used by Battle Line', () => {
    const player = { id: 'p1', name: 'Ken' };
    expect(getGameViewer({ players: { p1: player } }, 'p1').player).toBe(player);
    expect(getGameViewer({ players: { p1: player } }, 'spectator').role).toBe('spectator');
    expect(getGameViewer({ players: { p1: player } }, 'toString').role).toBe('spectator');
});
