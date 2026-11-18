import { expect, test, vi } from 'vitest';
import OfflinePlayersBanner from './OfflinePlayersBanner';

const roster = vi.hoisted(() => ({ players: [] }));
vi.mock('@hooks/useRoomPresence', () => ({ useRoomPresence: () => roster.players }));
vi.mock('@hooks/useSocketConnected', () => ({ useSocketConnected: () => true }));
vi.mock('../../i18n/useCopy.js', () => ({ useCopy: () => key => key }));

test('dismissal identity survives roster reordering and renaming but resets for different offline players', () => {
    roster.players = [{ playerId: 'a', name: 'Ken' }, { playerId: 'b', name: 'Ken' }];
    const render = () => OfflinePlayersBanner({ roomId: 'ABCD', gameId: 'catan' });
    const key = () => render().props.children[1].key;
    const firstKey = key();
    roster.players = [{ playerId: 'b', name: 'Amy' }, { playerId: 'a', name: 'Ken' }];
    expect(key()).toBe(firstKey);
    roster.players = [{ playerId: 'a', name: 'Ken' }, { playerId: 'c', name: 'Ken' }];
    expect(key()).not.toBe(firstKey);
    roster.players = [];
    expect(render()).toBeNull();
});
