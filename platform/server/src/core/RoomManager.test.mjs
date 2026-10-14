import { describe, it, expect, beforeEach } from 'vitest';

// RoomManager is exported as a singleton (CommonJS module.exports = new RoomManager()).
// We import it dynamically so Vitest's interop handles the CJS → ESM bridge,
// and we reset its state before each test.
const { default: roomManager } = await import('./RoomManager.js');

// Synthetic registry covering the games actually used in this suite. We inject
// it instead of awaiting the real `initialize()` because:
//   1. The ESM JSON-module import inside initialize() is hostile to Vitest CJS interop.
//   2. Tests want full control over min/max/modes to exercise validation edges.
const TEST_REGISTRY = [
    {
        id: 'battle-line',
        gamePlay: {
            minPlayers: 2, maxPlayers: 2,
            gameModes: ['CLASSIC', 'TACTICS'],
            defaultMode: 'CLASSIC',
        },
    },
    {
        id: 'treasure-hunt',
        gamePlay: {
            minPlayers: 2, maxPlayers: 3,
            gameModes: ['CLASSIC'],
            defaultMode: 'CLASSIC',
        },
    },
    {
        id: 'marrakech',
        gamePlay: {
            minPlayers: 2, maxPlayers: 4,
            gameModes: ['CLASSIC'],
            defaultMode: 'CLASSIC',
        },
    },
];

function reset() {
    roomManager.rooms.clear();
    roomManager.gameRegistry = TEST_REGISTRY;
}

beforeEach(() => {
    reset();
});

// ═══════════════════════════════════════════════════════════════════════════
// createRoom
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — createRoom', () => {
    it('has no game state until an engine initializes the game', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle_line');
        expect(room.gameState).toBeNull();
    });
    it('generates a 4-char uppercase alphanumeric room ID by default', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line');
        expect(room.id).toMatch(/^[A-Z0-9]{4}$/);
        expect(room.gameType).toBe('battle-line');
        expect(room.hostId).toBe('p1');
        expect(room.status).toBe('lobby');
        expect(room.players).toHaveLength(1);
        expect(room.players[0].playerId).toBe('p1');
        expect(room.players[0].isHost).toBe(true);
    });

    it('respects a forced room ID and uppercases it', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'ab12');
        expect(room.id).toBe('AB12');
    });

    it('truncates player names to 15 chars (host name sanitized)', () => {
        const longName = 'A'.repeat(50);
        const room = roomManager.createRoom('p1', 's1', longName, 'battle-line');
        expect(room.players[0].name).toHaveLength(15);
    });

    it('namespaces rooms by gameType — same ID under different games coexists', () => {
        const r1 = roomManager.createRoom('p1', 's1', 'A', 'battle-line', 'ROOM');
        const r2 = roomManager.createRoom('p2', 's2', 'B', 'treasure-hunt', 'ROOM');
        expect(roomManager.getRoom('battle-line', 'ROOM')).toBe(r1);
        expect(roomManager.getRoom('treasure-hunt', 'ROOM')).toBe(r2);
        expect(r1).not.toBe(r2);
    });

    // ── C2: gameSpec-driven initial settings ────────────────────────────────
    describe('C2: gameSpec-driven initial settings', () => {
        it('reads initial maxPlayers from gameSpec.gamePlay.maxPlayers', () => {
            const room = roomManager.createRoom('p1', 's1', 'Alice', 'marrakech');
            expect(room.settings.maxPlayers).toBe(4); // marrakech max
        });

        it('reads initial mode from gameSpec.gamePlay.defaultMode', () => {
            const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line');
            expect(room.settings.mode).toBe('CLASSIC');
        });

        it('falls back to maxPlayers=2 / mode=CLASSIC when game is unregistered', () => {
            const room = roomManager.createRoom('p1', 's1', 'Alice', 'unknown_game');
            expect(room.settings.maxPlayers).toBe(2);
            expect(room.settings.mode).toBe('CLASSIC');
        });
    });

    // ── H2: host name sanitization ──────────────────────────────────────────
    describe('H2: host name sanitization', () => {
        it('strips ASCII control characters', () => {
            const room = roomManager.createRoom('p1', 's1', 'Bad\x00Name\x1F', 'battle-line');
            expect(room.players[0].name).toBe('BadName');
        });

        it('trims leading/trailing whitespace', () => {
            const room = roomManager.createRoom('p1', 's1', '   Alice   ', 'battle-line');
            expect(room.players[0].name).toBe('Alice');
        });

        it('falls back to a random name when input is empty/whitespace', () => {
            const room = roomManager.createRoom('p1', 's1', '   ', 'battle-line');
            expect(room.players[0].name).toMatch(/^Player \d+$/);
        });

        it('falls back to a random name when input is non-string', () => {
            const room = roomManager.createRoom('p1', 's1', 12345, 'battle-line');
            expect(room.players[0].name).toMatch(/^Player \d+$/);
        });
    });

    it('new players seated=false, seatIndex=null by default (spectator model)', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line');
        expect(room.players[0].seated).toBe(false);
        expect(room.players[0].seatIndex).toBeNull();
    });

    it('rejects room 51 for one game without consuming another game budget', () => {
        for (let i = 0; i < 50; i++) {
            expect(roomManager.createRoom(
                `p${i}`, `s${i}`, `Player ${i}`, 'battle-line', String(i).padStart(4, '0'),
            )).not.toBeNull();
        }

        expect(roomManager.createRoom('blocked', 'blocked', 'Blocked', 'battle-line', '0050')).toBeNull();
        expect(roomManager.createRoom('other', 'other', 'Other', 'treasure-hunt', '0050')).not.toBeNull();
        expect([...roomManager.rooms.values()].filter(room => room.gameType === 'battle-line')).toHaveLength(50);
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// joinRoom
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — joinRoom', () => {
    it('returns stable internal codes for rejected joins', () => {
        const room = roomManager.createRoom('host', 's1', 'Host', 'battle-line', 'AAAA');
        room.players.push(...Array.from({ length: 19 }, (_, i) => ({
            playerId: `p${i}`, socketId: null, name: `P${i}`, online: false,
            seated: false, seatIndex: null,
        })));
        expect(roomManager.joinRoom('AAAA', 'overflow', 's2', 'Overflow', 'battle-line'))
            .toMatchObject({ code: 'member_capacity', error: expect.any(String) });

        room.players.pop();
        room.status = 'playing';
        expect(roomManager.joinRoom('AAAA', 'late', 's3', 'Late', 'battle-line'))
            .toMatchObject({ code: 'game_in_progress', error: expect.any(String) });
    });

    it('lets a second player join a lobby room as spectator', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const result = roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        expect(result.error).toBeFalsy();
        expect(result.room.players).toHaveLength(2);
        expect(result.room.players[1].playerId).toBe('p2');
        expect(result.room.players[1].seated).toBe(false); // spectator-by-default
    });

    // ── C3: auto-create flag ────────────────────────────────────────────────
    describe('C3: isNew flag on auto-create', () => {
        it('auto-creates a missing room and reports isNew=true', () => {
            const result = roomManager.joinRoom('ZZZZ', 'p1', 's1', 'Alice', 'battle-line');
            expect(result.isNew).toBe(true);
            expect(result.room.id).toBe('ZZZZ');
        });

        it('reports isNew=false when room already exists', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
            const result = roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
            expect(result.isNew).toBe(false);
        });

        it('reports isRejoin=true when same playerId reconnects', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
            roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
            const result = roomManager.joinRoom('AAAA', 'p1', 's-new', 'Alice', 'battle-line');
            expect(result.isRejoin).toBe(true);
            expect(result.room.players[0].socketId).toBe('s-new');
            expect(result.room.players[0].online).toBe(true);
        });
    });

    it('rejects joining a room that is mid-game with a new player', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        room.status = 'playing';
        const result = roomManager.joinRoom('AAAA', 'p3', 's3', 'Charlie', 'battle-line');
        expect(result.error).toBeTruthy();
    });

    it('rejects a new identity when a room already retains 20 members', () => {
        const room = roomManager.createRoom('p0', 's0', 'Player 0', 'marrakech', 'FULL');
        for (let i = 1; i < 20; i++) {
            expect(roomManager.joinRoom('FULL', `p${i}`, `s${i}`, `Player ${i}`, 'marrakech').error).toBeFalsy();
        }

        const rejected = roomManager.joinRoom('FULL', 'p20', 's20', 'Player 20', 'marrakech');
        expect(rejected.error).toBeTruthy();
        expect(room.players).toHaveLength(20);
        expect(room.players.some(player => player.playerId === 'p20')).toBe(false);
    });

    it('allows a retained identity to reconnect when the room has 20 members', () => {
        const room = roomManager.createRoom('p0', 's0', 'Player 0', 'marrakech', 'FULL');
        for (let i = 1; i < 20; i++) {
            roomManager.joinRoom('FULL', `p${i}`, `s${i}`, `Player ${i}`, 'marrakech');
        }
        roomManager.markPlayerOffline('marrakech', 'FULL', 'p0');

        const rejoined = roomManager.joinRoom('FULL', 'p0', 'replacement-socket', 'Player 0', 'marrakech');
        expect(rejoined.isRejoin).toBe(true);
        expect(rejoined.room.players).toHaveLength(20);
        expect(rejoined.room.players[0].socketId).toBe('replacement-socket');
        expect(rejoined.room.players[0].online).toBe(true);
    });

    // ── H1: name collision loop ─────────────────────────────────────────────
    describe('H1: name collision loop', () => {
        it('appends " (2)" to a duplicate name (single collision)', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
            const result = roomManager.joinRoom('AAAA', 'p2', 's2', 'Alice', 'battle-line');
            expect(result.room.players[1].name).toBe('Alice (2)');
        });

        it('progresses to " (3)" when (2) is also taken — the H1 bug fix', () => {
            // Battle line maxPlayers=2 in spec, but we test the algorithm directly
            // by using a 4-player game (marrakech)
            roomManager.createRoom('p1', 's1', 'Alice', 'marrakech', 'AAAA');
            roomManager.joinRoom('AAAA', 'p2', 's2', 'Alice', 'marrakech'); // → Alice (2)
            const r3 = roomManager.joinRoom('AAAA', 'p3', 's3', 'Alice', 'marrakech');
            expect(r3.room.players[2].name).toBe('Alice (3)');
        });

        it('progresses through arbitrary suffixes — (4), (5), …', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'marrakech', 'AAAA');
            roomManager.joinRoom('AAAA', 'p2', 's2', 'Alice', 'marrakech');
            roomManager.joinRoom('AAAA', 'p3', 's3', 'Alice', 'marrakech');
            const r4 = roomManager.joinRoom('AAAA', 'p4', 's4', 'Alice', 'marrakech');
            expect(r4.room.players[3].name).toBe('Alice (4)');
        });

        it('skips a suffix that is already literally in use', () => {
            // P1=Bob, P2 literally types "Bob (2)", P3 types "Bob" → must skip (2) → (3)
            roomManager.createRoom('p1', 's1', 'Bob', 'marrakech', 'AAAA');
            roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob (2)', 'marrakech');
            const r3 = roomManager.joinRoom('AAAA', 'p3', 's3', 'Bob', 'marrakech');
            expect(r3.room.players[2].name).toBe('Bob (3)');
        });
    });

    // ── H2: joinRoom sanitization ───────────────────────────────────────────
    describe('H2: joinRoom name sanitization', () => {
        it('strips control characters from joining player name', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
            const r = roomManager.joinRoom('AAAA', 'p2', 's2', 'Bo\x00b\x1F', 'battle-line');
            expect(r.room.players[1].name).toBe('Bob');
        });

        it('falls back to random name for empty/whitespace input', () => {
            roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
            const r = roomManager.joinRoom('AAAA', 'p2', 's2', '   ', 'battle-line');
            expect(r.room.players[1].name).toMatch(/^Player \d+$/);
        });
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// renamePlayer (H2)
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — renamePlayer (H2)', () => {
    beforeEach(() => {
        roomManager.createRoom('p1', 's1', 'Alice', 'marrakech', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'marrakech');
    });

    it('changes the name when valid', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 'NewAlice');
        expect(ok).toBe(true);
        const room = roomManager.getRoom('marrakech', 'AAAA');
        expect(room.players[0].name).toBe('NewAlice');
    });

    it('rejects empty / whitespace-only names', () => {
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', '')).toBe(false);
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', '   ')).toBe(false);
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', '\t \n')).toBe(false);
        // Name unchanged
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toBe('Alice');
    });

    it('rejects non-string input', () => {
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 12345)).toBe(false);
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', null)).toBe(false);
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', undefined)).toBe(false);
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'p1', { foo: 1 })).toBe(false);
    });

    it('strips control characters before validating', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 'New\x00Name\x1F');
        expect(ok).toBe(true);
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toBe('NewName');
    });

    it('rejects names that become empty after stripping control chars', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', '\x00\x01\x1F');
        expect(ok).toBe(false);
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toBe('Alice');
    });

    it('appends a suffix when renaming to a name another player holds', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 'Bob');
        expect(ok).toBe(true);
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toBe('Bob (2)');
    });

    it('returns false on no-op rename (same name)', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 'Alice');
        expect(ok).toBe(false);
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toBe('Alice');
    });

    it('truncates names to 15 chars', () => {
        const ok = roomManager.renamePlayer('marrakech', 'AAAA', 'p1', 'A'.repeat(50));
        expect(ok).toBe(true);
        expect(roomManager.getRoom('marrakech', 'AAAA').players[0].name).toHaveLength(15);
    });

    it('returns false for unknown player', () => {
        expect(roomManager.renamePlayer('marrakech', 'AAAA', 'ghost', 'X')).toBe(false);
    });

    it('returns false for unknown room', () => {
        expect(roomManager.renamePlayer('marrakech', 'NOPE', 'p1', 'X')).toBe(false);
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// updateSettings (C2)
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — updateSettings (C2 whitelist validation)', () => {
    beforeEach(() => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'BL00');
        roomManager.createRoom('p2', 's2', 'Bob',   'marrakech',   'MK00');
    });

    describe('access control', () => {
        it('rejects non-host attempts', () => {
            roomManager.joinRoom('BL00', 'p9', 's9', 'Eve', 'battle-line');
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p9', { mode: 'TACTICS' });
            expect(ok).toBe(false);
        });

        it('rejects updates during status="playing"', () => {
            const room = roomManager.getRoom('battle-line', 'BL00');
            room.status = 'playing';
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p1', { mode: 'TACTICS' });
            expect(ok).toBe(false);
        });

        it('rejects updates to non-existent rooms', () => {
            expect(roomManager.updateSettings('battle-line', 'NOPE', 'p1', { mode: 'TACTICS' })).toBe(false);
        });
    });

    describe('mode whitelist', () => {
        it('accepts a mode that is in the gameSpec.gameModes list', () => {
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p1', { mode: 'TACTICS' });
            expect(ok).toBe(true);
            expect(roomManager.getRoom('battle-line', 'BL00').settings.mode).toBe('TACTICS');
        });

        it('rejects a mode not in the whitelist', () => {
            const before = roomManager.getRoom('battle-line', 'BL00').settings.mode;
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p1', { mode: 'EVIL_MODE' });
            expect(ok).toBe(false);
            expect(roomManager.getRoom('battle-line', 'BL00').settings.mode).toBe(before);
        });

        it('rejects TACTICS for a game that only allows CLASSIC', () => {
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', { mode: 'TACTICS' });
            expect(ok).toBe(false);
        });

        it('rejects non-string mode', () => {
            expect(roomManager.updateSettings('battle-line', 'BL00', 'p1', { mode: 42 })).toBe(false);
            expect(roomManager.updateSettings('battle-line', 'BL00', 'p1', { mode: null })).toBe(false);
        });
    });

    describe('maxPlayers range check', () => {
        it('accepts maxPlayers within [minPlayers, maxPlayers]', () => {
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: 3 });
            expect(ok).toBe(true);
            expect(roomManager.getRoom('marrakech', 'MK00').settings.maxPlayers).toBe(3);
        });

        it('rejects maxPlayers above gameSpec.gamePlay.maxPlayers', () => {
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: 99 });
            expect(ok).toBe(false);
        });

        it('rejects maxPlayers below gameSpec.gamePlay.minPlayers', () => {
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: 1 });
            expect(ok).toBe(false);
        });

        it('rejects non-integer maxPlayers', () => {
            expect(roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: 2.5 })).toBe(false);
            expect(roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: '3' })).toBe(false);
        });
    });

    describe('field whitelist (no arbitrary key injection)', () => {
        it('rejects when only unknown fields are sent', () => {
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p1', { secretAdmin: true });
            expect(ok).toBe(false);
            const room = roomManager.getRoom('battle-line', 'BL00');
            expect(room.settings.secretAdmin).toBeUndefined();
        });

        it('ignores unknown fields even when valid fields are also sent', () => {
            const ok = roomManager.updateSettings('battle-line', 'BL00', 'p1', {
                mode: 'TACTICS',
                secretAdmin: true,
                evilFlag: 'x',
            });
            expect(ok).toBe(true);
            const room = roomManager.getRoom('battle-line', 'BL00');
            expect(room.settings.mode).toBe('TACTICS');
            expect(room.settings.secretAdmin).toBeUndefined();
            expect(room.settings.evilFlag).toBeUndefined();
        });

        it('rejects non-object input', () => {
            expect(roomManager.updateSettings('battle-line', 'BL00', 'p1', null)).toBe(false);
            expect(roomManager.updateSettings('battle-line', 'BL00', 'p1', 'string')).toBe(false);
            expect(roomManager.updateSettings('battle-line', 'BL00', 'p1', 42)).toBe(false);
        });

        it('rejects when one field is invalid even if another is valid (all-or-nothing)', () => {
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', {
                mode: 'CLASSIC',   // valid
                maxPlayers: 99,    // invalid → rejects whole call
            });
            expect(ok).toBe(false);
            // mode unchanged
            const room = roomManager.getRoom('marrakech', 'MK00');
            expect(room.settings.mode).toBe('CLASSIC');
        });
    });

    describe('seat ejection on maxPlayers shrink', () => {
        it('bumps seated players whose seatIndex exceeds the new maxPlayers', () => {
            // Marrakech 4-seat room, players at seats 0, 1, 2, 3
            const room = roomManager.getRoom('marrakech', 'MK00');
            roomManager.joinRoom('MK00', 'p3', 's3', 'C', 'marrakech');
            roomManager.joinRoom('MK00', 'p4', 's4', 'D', 'marrakech');
            roomManager.joinRoom('MK00', 'p5', 's5', 'E', 'marrakech');
            roomManager.takeSeat('marrakech', 'MK00', 'p2', 0);
            roomManager.takeSeat('marrakech', 'MK00', 'p3', 1);
            roomManager.takeSeat('marrakech', 'MK00', 'p4', 2);
            roomManager.takeSeat('marrakech', 'MK00', 'p5', 3);

            // Shrink to 2 seats: players at indices 2, 3 should be bumped back to spectate
            const ok = roomManager.updateSettings('marrakech', 'MK00', 'p2', { maxPlayers: 2 });
            expect(ok).toBe(true);
            expect(room.players.find(p => p.playerId === 'p2').seated).toBe(true);
            expect(room.players.find(p => p.playerId === 'p3').seated).toBe(true);
            expect(room.players.find(p => p.playerId === 'p4').seated).toBe(false);
            expect(room.players.find(p => p.playerId === 'p4').seatIndex).toBeNull();
            expect(room.players.find(p => p.playerId === 'p5').seated).toBe(false);
            expect(room.players.find(p => p.playerId === 'p5').seatIndex).toBeNull();
        });
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// leaveRoom
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — leaveRoom', () => {
    it('reports host transfer metadata', () => {
        roomManager.createRoom('host', 's1', 'Host', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'next', 's2', 'Next', 'battle-line');

        expect(roomManager.leaveRoom('battle-line', 'AAAA', 'host')).toMatchObject({
            destroyed: false,
            hostTransfer: { previousHostId: 'host', playerId: 'next' },
        });
    });

    it('destroys an empty room when last player leaves', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const result = roomManager.leaveRoom('battle-line', 'AAAA', 'p1');
        expect(result.destroyed).toBe(true);
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeUndefined();
    });

    it('transfers host when the host leaves a non-empty room', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        const result = roomManager.leaveRoom('battle-line', 'AAAA', 'p1');
        expect(result.destroyed).toBe(false);
        expect(result.room.hostId).toBe('p2');
        expect(result.room.players[0].isHost).toBe(true);
    });

    it('returns null when given non-existent room', () => {
        const result = roomManager.leaveRoom('battle-line', 'NOPE', 'p1');
        expect(result).toBeNull();
    });

    it('requires 3 args (gameType, roomId, playerId) — regression for the 2-arg bug', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const buggy = roomManager.leaveRoom('AAAA', 'p1'); // 2-arg call
        expect(buggy).toBeNull();
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeDefined();

        const fixed = roomManager.leaveRoom('battle-line', 'AAAA', 'p1');
        expect(fixed.destroyed).toBe(true);
    });

    it('marks a seated player offline instead of removing them mid-game', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        roomManager.takeSeat('battle-line', 'AAAA', 'p1', 0);
        roomManager.takeSeat('battle-line', 'AAAA', 'p2', 1);
        room.status = 'playing';

        const result = roomManager.leaveRoom('battle-line', 'AAAA', 'p1');
        expect(result.destroyed).toBe(false);
        expect(result.markedOffline).toBe(true);
        // 玩家仍在房间里（gameState 引用保持有效），但已离线
        const p1 = result.room.players.find(p => p.playerId === 'p1');
        expect(p1).toBeDefined();
        expect(p1.online).toBe(false);
        expect(typeof p1.offlineSince).toBe('number');
        // 仍可重连回来
        const rejoined = roomManager.rejoinRoom('battle-line', 'AAAA', 'p1', 's1b');
        expect(rejoined.players.find(p => p.playerId === 'p1').online).toBe(true);
    });

    it('still removes a spectator (not seated) while the game is playing', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        roomManager.joinRoom('AAAA', 'p3', 's3', 'Eve', 'battle-line');
        roomManager.takeSeat('battle-line', 'AAAA', 'p1', 0);
        roomManager.takeSeat('battle-line', 'AAAA', 'p2', 1);
        room.status = 'playing';

        const result = roomManager.leaveRoom('battle-line', 'AAAA', 'p3');
        expect(result.destroyed).toBe(false);
        expect(result.markedOffline).toBeUndefined();
        expect(result.room.players.some(p => p.playerId === 'p3')).toBe(false);
    });
});

describe('RoomManager — destroyRoom', () => {
    it('removes an active room explicitly', () => {
        roomManager.createRoom('host', 's1', 'Host', 'battle-line', 'AAAA');

        expect(roomManager.destroyRoom('battle-line', 'AAAA')?.id).toBe('AAAA');
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeUndefined();
        expect(roomManager.destroyRoom('battle-line', 'AAAA')).toBeNull();
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// markPlayerOffline / rejoinRoom
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — markPlayerOffline / rejoinRoom', () => {
    it('marks a player offline without removing them', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const room = roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        expect(room.players[0].online).toBe(false);
    });

    it('rejoinRoom restores online status and updates socketId', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        const room = roomManager.rejoinRoom('battle-line', 'AAAA', 'p1', 's2');
        expect(room.players[0].online).toBe(true);
        expect(room.players[0].socketId).toBe('s2');
    });

    it('rejoinRoom returns null for unknown player', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const result = roomManager.rejoinRoom('battle-line', 'AAAA', 'unknown', 's-new');
        expect(result).toBeNull();
    });

    // ─── H5: offlineSince lifecycle ─────────────────────────────────────────
    it('createRoom initializes offlineSince=null on the host', () => {
        const room = roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        expect(room.players[0].offlineSince).toBeNull();
    });

    it('joinRoom initializes offlineSince=null on new players', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const { room } = roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        const bob = room.players.find(p => p.playerId === 'p2');
        expect(bob.offlineSince).toBeNull();
    });

    it('markPlayerOffline sets offlineSince to a numeric timestamp', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const before = Date.now();
        const room = roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        const after = Date.now();
        expect(room.players[0].online).toBe(false);
        expect(typeof room.players[0].offlineSince).toBe('number');
        expect(room.players[0].offlineSince).toBeGreaterThanOrEqual(before);
        expect(room.players[0].offlineSince).toBeLessThanOrEqual(after);
    });

    it('rejoinRoom clears offlineSince back to null', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        const room = roomManager.rejoinRoom('battle-line', 'AAAA', 'p1', 's2');
        expect(room.players[0].offlineSince).toBeNull();
    });

    it('joinRoom existing-player rejoin path clears offlineSince', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        const { room, isRejoin } = roomManager.joinRoom('AAAA', 'p1', 's-new', 'Alice', 'battle-line');
        expect(isRejoin).toBe(true);
        expect(room.players[0].online).toBe(true);
        expect(room.players[0].offlineSince).toBeNull();
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// sweepInactiveRooms (H5)
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — sweepInactiveRooms (H5)', () => {
    it('destroys a room where all players have been offline beyond threshold', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p2');

        const room = roomManager.getRoom('battle-line', 'AAAA');
        // 由 markPlayerOffline 设置时间戳，取最近的 (newest)
        const newestOffline = Math.max(...room.players.map(p => p.offlineSince));

        // Inject `now` 大于 newestOffline + 1000ms (阈值 1000ms)
        const destroyed = roomManager.sweepInactiveRooms(1000, newestOffline + 1001);
        expect(destroyed).toEqual([{ gameType: 'battle-line', roomId: 'AAAA' }]);
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeUndefined();
    });

    it('keeps a room if any player is still online', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'p2', 's2', 'Bob', 'battle-line');
        // 只让 p1 下线，p2 还在线
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');

        const room = roomManager.getRoom('battle-line', 'AAAA');
        const destroyed = roomManager.sweepInactiveRooms(1000, room.players[0].offlineSince + 999999);
        expect(destroyed).toEqual([]);
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeDefined();
    });

    it('keeps a room if even one player went offline recently (newestOffline semantics)', () => {
        // 两人房：A 早就掉线，B 刚刚才掉线 — 应保留 (因为 B 还在断线重连窗口内)
        roomManager.createRoom('pA', 'sA', 'Alice', 'battle-line', 'AAAA');
        roomManager.joinRoom('AAAA', 'pB', 'sB', 'Bob', 'battle-line');

        const room = roomManager.getRoom('battle-line', 'AAAA');
        // 手动注入：A 已经离线 10000ms 之前，B 才离线 100ms 前
        const now = 1_000_000;
        const a = room.players.find(p => p.playerId === 'pA');
        const b = room.players.find(p => p.playerId === 'pB');
        a.online = false; a.offlineSince = now - 10000;
        b.online = false; b.offlineSince = now - 100;

        // 阈值 5000ms — 比 A 老但比 B 新，仍应保留（取 newestOffline = B 的）
        const destroyed = roomManager.sweepInactiveRooms(5000, now);
        expect(destroyed).toEqual([]);
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeDefined();
    });

    it('keeps a room if any player has online=false but no numeric offlineSince', () => {
        // 防御性检查：异常状态下 (e.g. 直接 mutate state) 不应误删
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        const room = roomManager.getRoom('battle-line', 'AAAA');
        room.players[0].online = false;
        room.players[0].offlineSince = null;

        const destroyed = roomManager.sweepInactiveRooms(1000, Date.now() + 999999);
        expect(destroyed).toEqual([]);
        expect(roomManager.getRoom('battle-line', 'AAAA')).toBeDefined();
    });

    it('is a no-op when the rooms map is empty', () => {
        const destroyed = roomManager.sweepInactiveRooms(1000);
        expect(destroyed).toEqual([]);
    });

    it('destroys multiple eligible rooms in one sweep, returns all', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.createRoom('p2', 's2', 'Bob', 'treasure-hunt', 'BBBB');
        roomManager.markPlayerOffline('battle-line', 'AAAA', 'p1');
        roomManager.markPlayerOffline('treasure-hunt', 'BBBB', 'p2');

        const newest = Math.max(
            roomManager.getRoom('battle-line', 'AAAA').players[0].offlineSince,
            roomManager.getRoom('treasure-hunt', 'BBBB').players[0].offlineSince
        );
        const destroyed = roomManager.sweepInactiveRooms(0, newest + 1);
        // 两个房间都被销毁，顺序不固定 (Map 迭代顺序按插入序，所以是 [AAAA, BBBB])
        expect(destroyed).toHaveLength(2);
        expect(destroyed).toEqual(expect.arrayContaining([
            { gameType: 'battle-line', roomId: 'AAAA' },
            { gameType: 'treasure-hunt', roomId: 'BBBB' },
        ]));
        expect(roomManager.rooms.size).toBe(0);
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// findRoomsByPlayerId
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — findRoomsByPlayerId', () => {
    it('finds all rooms a player participates in', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        roomManager.createRoom('p1', 's2', 'Alice', 'treasure-hunt', 'BBBB');
        roomManager.createRoom('p2', 's3', 'Bob', 'battle-line', 'CCCC');
        const rooms = roomManager.findRoomsByPlayerId('p1');
        expect(rooms).toHaveLength(2);
        const ids = rooms.map(r => r.id).sort();
        expect(ids).toEqual(['AAAA', 'BBBB']);
    });

    it('returns an empty array for a stranger', () => {
        roomManager.createRoom('p1', 's1', 'Alice', 'battle-line', 'AAAA');
        expect(roomManager.findRoomsByPlayerId('nobody')).toEqual([]);
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// takeSeat / leaveSeat (seat/spectator system)
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — takeSeat / leaveSeat', () => {
    it('returns stable internal codes for rejected seat changes', () => {
        expect(roomManager.takeSeat('battle-line', 'NONE', 'host', 0))
            .toMatchObject({ success: false, code: 'room_not_found' });
        expect(roomManager.leaveSeat('battle-line', 'NONE', 'host'))
            .toMatchObject({ success: false, code: 'room_not_found' });

        const room = roomManager.createRoom('host', 's1', 'Host', 'battle-line', 'AAAA');
        expect(roomManager.takeSeat('battle-line', 'AAAA', 'host', 99))
            .toMatchObject({ success: false, code: 'invalid_seat' });
        expect(roomManager.takeSeat('battle-line', 'AAAA', 'missing', 0))
            .toMatchObject({ success: false, code: 'member_not_found' });
        expect(roomManager.leaveSeat('battle-line', 'AAAA', 'host'))
            .toMatchObject({ success: false, code: 'already_unseated' });

        roomManager.joinRoom('AAAA', 'guest', 's2', 'Guest', 'battle-line');
        roomManager.takeSeat('battle-line', 'AAAA', 'host', 0);
        expect(roomManager.takeSeat('battle-line', 'AAAA', 'guest', 0))
            .toMatchObject({ success: false, code: 'seat_occupied' });

        room.status = 'playing';
        expect(roomManager.takeSeat('battle-line', 'AAAA', 'guest', 1))
            .toMatchObject({ success: false, code: 'game_in_progress' });
        expect(roomManager.leaveSeat('battle-line', 'AAAA', 'host'))
            .toMatchObject({ success: false, code: 'game_in_progress' });
    });

    beforeEach(() => {
        roomManager.createRoom('p1', 's1', 'Alice', 'marrakech', 'MK00');
        roomManager.joinRoom('MK00', 'p2', 's2', 'Bob', 'marrakech');
    });

    describe('takeSeat', () => {
        it('seats a player at the given index', () => {
            const r = roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            expect(r.success).toBe(true);
            const me = r.room.players.find(p => p.playerId === 'p1');
            expect(me.seated).toBe(true);
            expect(me.seatIndex).toBe(0);
        });

        it('allows switching seats: player moves from seat 0 to seat 1', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const r = roomManager.takeSeat('marrakech', 'MK00', 'p1', 1);
            expect(r.success).toBe(true);
            const me = r.room.players.find(p => p.playerId === 'p1');
            expect(me.seatIndex).toBe(1);
        });

        it('clicking own seat is a no-op success', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const r = roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            expect(r.success).toBe(true);
        });

        it('rejects taking a seat occupied by someone else', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const r = roomManager.takeSeat('marrakech', 'MK00', 'p2', 0);
            expect(r.success).toBe(false);
            expect(r.error).toBeTruthy();
        });

        it('rejects out-of-range seatIndex', () => {
            // marrakech default maxPlayers=4
            const r1 = roomManager.takeSeat('marrakech', 'MK00', 'p1', -1);
            expect(r1.success).toBe(false);
            const r2 = roomManager.takeSeat('marrakech', 'MK00', 'p1', 99);
            expect(r2.success).toBe(false);
        });

        it('rejects non-numeric seatIndex (malicious payload)', () => {
            expect(roomManager.takeSeat('marrakech', 'MK00', 'p1', 'evil').success).toBe(false);
            expect(roomManager.takeSeat('marrakech', 'MK00', 'p1', null).success).toBe(false);
            expect(roomManager.takeSeat('marrakech', 'MK00', 'p1', {}).success).toBe(false);
        });

        it('rejects fractional and NaN seatIndex without mutating the player', () => {
            for (const invalidSeat of [0.25, 0.5, Number.NaN]) {
                const result = roomManager.takeSeat(
                    'marrakech', 'MK00', 'p1', invalidSeat
                );
                const player = roomManager.getRoom('marrakech', 'MK00')
                    .players.find(p => p.playerId === 'p1');

                expect(result.success).toBe(false);
                expect(player.seated).toBe(false);
                expect(player.seatIndex).toBeNull();
            }
        });

        it('rejects taking a seat while game is in progress', () => {
            const room = roomManager.getRoom('marrakech', 'MK00');
            room.status = 'playing';
            const r = roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            expect(r.success).toBe(false);
        });

        it('rejects taking a seat from outside the room', () => {
            const r = roomManager.takeSeat('marrakech', 'MK00', 'ghost', 0);
            expect(r.success).toBe(false);
        });
    });

    describe('leaveSeat', () => {
        it('returns a seated player to spectator status', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const r = roomManager.leaveSeat('marrakech', 'MK00', 'p1');
            expect(r.success).toBe(true);
            const me = r.room.players.find(p => p.playerId === 'p1');
            expect(me.seated).toBe(false);
            expect(me.seatIndex).toBeNull();
        });

        it('rejects when not seated', () => {
            const r = roomManager.leaveSeat('marrakech', 'MK00', 'p1');
            expect(r.success).toBe(false);
        });

        it('rejects during status="playing"', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const room = roomManager.getRoom('marrakech', 'MK00');
            room.status = 'playing';
            const r = roomManager.leaveSeat('marrakech', 'MK00', 'p1');
            expect(r.success).toBe(false);
        });
    });

    describe('getSeatedPlayers', () => {
        it('returns only seated players, sorted by seatIndex', () => {
            roomManager.takeSeat('marrakech', 'MK00', 'p2', 1);
            roomManager.takeSeat('marrakech', 'MK00', 'p1', 0);
            const room = roomManager.getRoom('marrakech', 'MK00');
            const seated = roomManager.getSeatedPlayers(room);
            expect(seated).toHaveLength(2);
            expect(seated[0].playerId).toBe('p1'); // seat 0 first
            expect(seated[1].playerId).toBe('p2');
        });

        it('returns empty array when no one is seated', () => {
            const room = roomManager.getRoom('marrakech', 'MK00');
            expect(roomManager.getSeatedPlayers(room)).toEqual([]);
        });
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// Timestamps — room.createdAt + per-player firstJoinedAt / lastJoinedAt
// (createdAt/firstJoinedAt are historical facts; only lastJoinedAt advances on
//  rejoin. Used by the lobby's "all active rooms" list to sort recent-first.)
// ═══════════════════════════════════════════════════════════════════════════
describe('RoomManager — timestamps', () => {
    it('createRoom stamps room.createdAt and the host first/last join times', () => {
        const before = Date.now();
        const room = roomManager.createRoom('h1', 's1', 'Host', 'battle-line');
        const after = Date.now();
        expect(room.createdAt).toBeGreaterThanOrEqual(before);
        expect(room.createdAt).toBeLessThanOrEqual(after);
        const host = room.players[0];
        expect(host.firstJoinedAt).toBe(room.createdAt);
        expect(host.lastJoinedAt).toBe(room.createdAt);
    });

    it('joinRoom stamps a brand-new player with equal first/last join times', () => {
        const room = roomManager.createRoom('h1', 's1', 'Host', 'battle-line');
        const { room: r } = roomManager.joinRoom(room.id, 'p2', 's2', 'P2', 'battle-line');
        const p2 = r.players.find(p => p.playerId === 'p2');
        expect(typeof p2.firstJoinedAt).toBe('number');
        expect(p2.lastJoinedAt).toBe(p2.firstJoinedAt);
    });

    it('rejoinRoom advances lastJoinedAt but preserves firstJoinedAt', async () => {
        const room = roomManager.createRoom('h1', 's1', 'Host', 'battle-line');
        const host = room.players[0];
        const first = host.firstJoinedAt;
        await new Promise(r => setTimeout(r, 3));
        roomManager.rejoinRoom('battle-line', room.id, 'h1', 's1b');
        expect(host.firstJoinedAt).toBe(first);
        expect(host.lastJoinedAt).toBeGreaterThan(first);
    });

    it('joinRoom on an existing player advances lastJoinedAt, keeps firstJoinedAt', async () => {
        const room = roomManager.createRoom('h1', 's1', 'Host', 'battle-line');
        roomManager.joinRoom(room.id, 'p2', 's2', 'P2', 'battle-line');
        const p2First = room.players.find(p => p.playerId === 'p2').firstJoinedAt;
        await new Promise(r => setTimeout(r, 3));
        roomManager.joinRoom(room.id, 'p2', 's2b', 'P2', 'battle-line');
        const p2 = room.players.find(p => p.playerId === 'p2');
        expect(p2.firstJoinedAt).toBe(p2First);
        expect(p2.lastJoinedAt).toBeGreaterThan(p2First);
    });
});
