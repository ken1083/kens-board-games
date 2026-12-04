import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// AGENTS.md socket rules, enforced by source scan (same approach as server-logging-source.test.mjs).
const gameRoots = fs.readdirSync('games', { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .flatMap(entry => ['backend', 'frontend'].map(part => path.join('games', entry.name, part)))
    .filter(fs.existsSync);
const roots = ['platform/server/src', 'platform/web/src', 'shared', ...gameRoots];
function sourceFiles(root) {
    const result = [];
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const full = path.join(root, entry.name);
        if (entry.isDirectory()) result.push(...sourceFiles(full));
        else if (/\.(js|jsx|cjs)$/.test(entry.name) && !entry.name.includes('.test.')) result.push(full);
    }
    return result;
}

// Socket.IO / engine.io built-in events have no entry in shared/events.js.
const RESERVED = new Set(['connect', 'disconnect', 'connect_error', 'connection', 'open']);
const LITERAL_EVENT = /(\w+)\.(on|once|off|emit)\(\s*['"`]([^'"`]+)['"`]|\b(?:safeOn|onWithSession)\(\s*\w+\s*,\s*['"`]([^'"`]+)['"`]/g;
const OFF_WITHOUT_CALLBACK = /\.off\(\s*[^,()]*\)/;

function literalEventOffenders(source) {
    return [...source.matchAll(LITERAL_EVENT)]
        .filter(([, receiver]) => receiver !== 'process')
        .map(match => match[3] ?? match[4])
        .filter(name => !RESERVED.has(name));
}
function stripComments(source) {
    return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const sources = roots.flatMap(sourceFiles).map(file => [file, stripComments(fs.readFileSync(file, 'utf8'))]);

describe('socket event source contract', () => {
    it('detects the patterns it guards against', () => {
        expect(literalEventOffenders("socket.emit('join-room', id)")).toEqual(['join-room']);
        expect(literalEventOffenders("safeOn(socket, 'chat', handler)")).toEqual(['chat']);
        expect(literalEventOffenders("socket.emit(CLIENT_EVENTS.JOIN_ROOM, id); socket.on('connect', f)")).toEqual([]);
        expect(OFF_WITHOUT_CALLBACK.test('socket.off(SERVER_EVENTS.ROOM_UPDATED)')).toBe(true);
        expect(OFF_WITHOUT_CALLBACK.test('socket.off(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated)')).toBe(false);
        expect(literalEventOffenders("socket.once(\"x\",f)")).toEqual(['x']);
    });

    it('uses shared/events.js constants instead of string event names', () => {
        const offenders = sources
            .map(([file, source]) => [file, literalEventOffenders(source)])
            .filter(([, names]) => names.length > 0);
        expect(offenders).toEqual([]);
    });

    it('never removes listeners without the named callback', () => {
        const offenders = sources.filter(([, source]) => OFF_WITHOUT_CALLBACK.test(source)).map(([file]) => file);
        expect(offenders).toEqual([]);
    });
});
