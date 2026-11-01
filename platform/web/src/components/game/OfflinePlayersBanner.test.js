import { expect, test, vi } from 'vitest';
import OfflinePlayersBanner from './OfflinePlayersBanner';

const roster = vi.hoisted(() => ({ players: [] }));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'ABCD' }) }));
vi.mock('@hooks/useRoomPresence', () => ({ useRoomPresence: () => roster.players }));

test('dismissal identity survives roster reordering and renaming but resets for different offline players', () => {
    roster.players = [{ playerId: 'a', name: 'Ken' }, { playerId: 'b', name: 'Ken' }];
    const first = OfflinePlayersBanner();
    roster.players = [{ playerId: 'b', name: 'Amy' }, { playerId: 'a', name: 'Ken' }];
    expect(OfflinePlayersBanner().key).toBe(first.key);
    roster.players = [{ playerId: 'a', name: 'Ken' }, { playerId: 'c', name: 'Ken' }];
    expect(OfflinePlayersBanner().key).not.toBe(first.key);
    roster.players = [];
    expect(OfflinePlayersBanner()).toBeNull();
});
