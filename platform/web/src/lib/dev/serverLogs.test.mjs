import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_LOG, TYPE, addLogs, brief, collapse, columnsOf, filterLogs, findIssues, flatten, groupLogs, inTime, minuteOf, nearby, parseLogs, roomLogs, sortLogs, timeBars, toCsv } from './serverLogs.js';

const base = '"service":"onlinegames-server","environment":"production","release":"c38662b","instanceId":"srv-1"';
const started = `{"level":"info","time":"2026-12-25T18:25:08.878Z",${base},"event":"server.started","result":"success","port":3000}`;
const created = `{"level":"info","time":"2026-12-25T18:25:09.093Z",${base},"playerId":"a0c28928","socketId":"Ovx","event":"room.created","result":"success","gameType":"battle-line","roomId":"ZUX2"}`;
const refused = `{"level":"info","time":"2026-12-25T18:25:09.096Z",${base},"playerId":"f1238b29","socketId":"8TV","event":"game.started","result":"rejected","gameType":"battle-line","roomId":"ZUX2","reason":"incorrect_seated_player_count"}`;
const crashed = `{"level":"error","time":"2026-12-25T18:25:10.000Z",${base},"event":"socket.handler_failed","err":{"type":"TypeError","message":"boom","stack":"TypeError: boom\\n    at x.js:1"}}`;
const load = (...lines) => addLogs(EMPTY_LOG, parseLogs(lines.join('\n'))).entries;
const entries = load(started, created, refused, crashed);

describe('parseLogs', () => {
  it('reads one entry per line, with or without a prefix from Render or the terminal', () => {
    const parsed = parseLogs(`Dec 26 02:25:09 AM  [srv-1] ${created}\r\n[1] ${refused}\n\n`);
    expect(parsed.map(entry => entry.event)).toEqual(['room.created', 'game.started']);
  });
  it('keeps lines that are not JSON, so nothing disappears', () => {
    expect(parseLogs('==> Your service is live\n{"level":"info","time":')).toEqual([
      { text: '==> Your service is live' }, { text: '{"level":"info","time":' },
    ]);
  });
  it('keeps a plain line that ends in a number', () => {
    expect(parseLogs('npm error code 1')).toEqual([{ text: 'npm error code 1' }]);
  });
  it('reads the pino-pretty lines that npm run dev prints', () => {
    expect(parseLogs('[1] [03:24:27] INFO: game.started rejected {"roomId":"CLNE"}\n[1] [03:24:28] WARN: ops.snapshot  {"rooms":1}\n[1] [03:24:29] INFO: server.stopped success')).toEqual([
      { time: '03:24:27', level: 'info', event: 'game.started', result: 'rejected', roomId: 'CLNE' },
      { time: '03:24:28', level: 'warn', event: 'ops.snapshot', result: '', rooms: 1 },
      { time: '03:24:29', level: 'info', event: 'server.stopped', result: 'success' },
    ]);
  });
  it('keeps an error that npm run dev prints over several lines with its line', () => {
    const block = ['[1]     err: {', '[1]       "type": "Error",', '[1]       "message": "no \\"x\\"",', '[1]       "stack":',
      '[1]           Error: no "x"', '[1]               at a.js:1', '[1]       "code": "EACCES"', '[1]     }'];
    const failed = '[1] [03:24:27] ERROR: http.request_failed failed {"statusCode":500}';
    expect(parseLogs([failed, ...block, 'next'].join('\r\n'))).toEqual([
      { time: '03:24:27', level: 'error', event: 'http.request_failed', result: 'failed', statusCode: 500,
        err: { type: 'Error', message: 'no "x"', stack: 'Error: no "x"\n    at a.js:1', code: 'EACCES' } },
      { text: 'next' },
    ]);
    // Half a block stays as plain lines, so nothing disappears.
    expect(parseLogs([failed, ...block.slice(0, 5)].join('\n'))).toHaveLength(6);
  });
  it('takes any value in the fields the page shows as text', () => {
    expect(parseLogs('{"playerId":1,"roomId":{"a":1},"event":["x"],"reason":null,"port":3000,"err":{"stack":{"b":2}}}')).toEqual([
      { playerId: '1', roomId: '{"a":1}', event: '["x"]', reason: null, port: 3000, err: { stack: '{"b":2}' } },
    ]);
  });
  it('keeps a line that is nested too deep as plain text', () => {
    const deep = `${'{"a":'.repeat(20000)}1${'}'.repeat(20000)}`;
    expect(parseLogs(deep)).toEqual([{ text: deep }]);
  });
  it('returns nothing for empty input', () => {
    expect(parseLogs(' \n ')).toEqual([]);
  });
});

afterEach(() => { vi.useRealTimers(); });

describe('addLogs', () => {
  it('sorts each line into a type and a severity', () => {
    expect(entries.map(({ type, severity }) => [type, severity])).toEqual([
      ['server/boot', ''], ['room/open', ''], ['game/run', 'no'], ['server/err', 'bad'],
    ]);
    expect(load('npm error code 1', '==> Your service is live', '{"level":"warn","event":"something.new"}').map(({ type, severity }) => [type, severity]))
      .toEqual([['other/line', 'bad'], ['other/line', ''], ['other/line', 'warn']]);
  });
  it('takes a plain line for an error only when it reports one', () => {
    const severities = load('found 0 errors', 'No errors, 2 warnings', '0 fatal errors', '{"text":null}', '10 errors', '0 errors, then a fatal error', 'vite v8.4.0 error when starting').map(({ severity }) => severity);
    expect(severities).toEqual(['', '', '', '', 'bad', 'bad', 'bad']);
  });
  it('does not take a built-in name of JavaScript for a type', () => {
    expect(load('{"event":"constructor"}', '{"event":"__proto__"}').map(({ type }) => type)).toEqual(['other/line', 'other/line']);
  });
  it('gives players letters in order of appearance and keeps them when old lines are dropped', () => {
    const line = playerId => ({ event: 'socket.connected', playerId });
    const first = addLogs(EMPTY_LOG, [line('a0c2'), line('f123')], 2);
    const second = addLogs(first, [line('a0c2'), line('9b0e')], 2);
    expect(second.entries.map(({ id, player }) => [id, player])).toEqual([[3, 'A'], [4, 'C']]);
    expect(first.entries.map(({ id, player }) => [id, player])).toEqual([[1, 'A'], [2, 'B']]);
  });
  it('reads a full time and the time of day that npm run dev prints', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 12) });
    const [full, short, none] = load(started, '[03:24:27] INFO: game.started success', 'plain');
    expect(full.ms).toBe(Date.parse('2026-12-25T18:25:08.878Z'));
    expect(new Date(short.ms).toTimeString()).toMatch(/^03:24:27/);
    expect(none.ms).toBeUndefined();
  });
  describe('puts terminal lines, which have only the time of day, on the right day', () => {
    const days = (now, ...times) => {
      vi.useFakeTimers({ toFake: ['Date'], now });
      return load(...times.map(time => (time.includes(':') ? `[${time}] INFO: room.joined success` : time))).map(({ ms }) => ms && new Date(ms).toLocaleString('sv-SE').slice(5));
    };
    it('goes back a day at each midnight in the log', () => {
      expect(days(new Date(2027, 0, 1, 9), '23:59:58', 'plain', '00:00:02', '23:00:00', '08:00:00'))
        .toEqual(['12-30 23:59:58', undefined, '12-31 00:00:02', '12-31 23:00:00', '01-01 08:00:00']);
    });
    it('takes a time later than now for yesterday', () => {
      expect(days(new Date(2026, 11, 30, 0, 5), '23:50:00', '23:58:00')).toEqual(['12-29 23:50:00', '12-29 23:58:00']);
    });
    it('stays on the same day when the clock was set back a little', () => {
      expect(days(new Date(2026, 11, 30, 12), '10:00:05', '10:00:03')).toEqual(['12-30 10:00:05', '12-30 10:00:03']);
    });
  });
});

describe('filterLogs', () => {
  const events = filters => filterLogs(entries, filters).map(entry => entry.record.event);
  it('shows every line without filters', () => {
    expect(filterLogs(entries, {})).toEqual(entries);
  });
  it('combines filters', () => {
    expect(events({ roomId: ['ZUX2'] })).toEqual(['room.created', 'game.started']);
    expect(events({ roomId: ['ZUX2'], playerId: ['a0c28928'] })).toEqual(['room.created']);
    expect(events({ roomId: ['ZUX2'], problems: true })).toEqual(['game.started']);
  });
  it('takes several values of one filter, and every value when none is chosen', () => {
    const lines = load(...['b', 'c', 'd'].map(playerId => JSON.stringify({ event: 'room.joined', playerId })), started);
    const people = filters => filterLogs(lines, filters).map(entry => entry.record.playerId);
    expect(people({ playerId: ['c', 'd'] })).toEqual(['c', 'd']);
    expect(people({ playerId: ['c', 'd'], [TYPE]: ['game/run'] })).toEqual([]);
    expect(people({ playerId: [] })).toHaveLength(4);
    expect(events({ [TYPE]: ['server/err', 'server/boot'] })).toEqual(['server.started', 'socket.handler_failed']);
  });
  it('keeps or hides lines by any field, nested ones too', () => {
    expect(events({ fields: [{ key: 'err.type', value: 'TypeError' }] })).toEqual(['socket.handler_failed']);
    expect(events({ fields: [{ key: 'level', value: 'info', not: true }] })).toEqual(['socket.handler_failed']);
    expect(events({ fields: [{ key: 'port', value: '3000' }] })).toEqual(['server.started']);
  });
  it('searches the whole line and the text the page shows, ignoring case', () => {
    expect(events({ query: ' BOOM ' })).toEqual(['socket.handler_failed']);
    expect(filterLogs(entries, { query: '玩家 b' }, entry => `玩家 ${entry.player}`)).toEqual([entries[2]]);
  });
  it('hides heartbeats until they are asked for', () => {
    const beat = load('{"level":"info","event":"ops.snapshot"}');
    expect(filterLogs(beat, {})).toEqual([]);
    expect(filterLogs(beat, { heartbeats: true })).toEqual(beat);
    expect(filterLogs(beat, { [TYPE]: ['server/beat'] })).toEqual(beat);
  });
});

it('ignores a time that no date field can hold', () => {
  for (const time of ['+275760-09-13T00:00:00.000Z', '-271821-04-20T00:00:00.000Z', '99999', 'nope', '']) expect(load(JSON.stringify({ time }))[0].ms, time).toBeUndefined();
  expect(load('{"time":"9999-12-31T00:00:00.000Z"}')[0].ms).toBeGreaterThan(0);
});

it('keeps lines from one minute to another, both included, and either one may be empty', () => {
  const lines = load(...['09:59:59', '10:00:00', '10:05:59', '10:06:00'].map(time => JSON.stringify({ time: `2026-12-30T${time}` })), 'a line without a time');
  const times = range => inTime(lines, range).map(({ record }) => (record.time ?? record.text).slice(11));
  expect(times({ from: '2026-12-30T10:00', to: '2026-12-30T10:05' })).toEqual(['10:00:00', '10:05:59']);
  expect(times({ from: '2026-12-30T10:05' })).toEqual(['10:05:59', '10:06:00']);
  expect(times({ to: '2026-12-30T09:59' })).toEqual(['09:59:59']);
  expect(inTime(lines, undefined)).toEqual(lines);
  expect(minuteOf(lines[2].ms)).toBe('2026-12-30T10:05');
});

describe('table', () => {
  const lines = load('{"release":"r1","path":"/a","durationMs":9,"level":"info"}', '{"durationMs":120,"memory":{"rssBytes":7}}', '{"level":"warn","path":null,"durationMs":1.5}', '{"gameTypes":["catan","marrakech"]}');
  const ids = entries => entries.map(({ id }) => id);

  it('filters any field, also numbers, lists, fields inside fields and lines without the field', () => {
    expect(ids(filterLogs(lines, { durationMs: ['9', '1.5'] }))).toEqual([1, 3]);
    expect(ids(filterLogs(lines, { 'memory.rssBytes': ['7'] }))).toEqual([2]);
    expect(ids(filterLogs(lines, { gameTypes: ['catan, marrakech'] }))).toEqual([4]);
    expect(ids(filterLogs(lines, { path: [''] }))).toEqual([2, 3, 4]);
    expect(ids(filterLogs(lines, { path: ['', '/a'] }))).toEqual([1, 2, 3, 4]);
  });

  it('sorts numbers by size and keeps lines without a value last', () => {
    expect(ids(sortLogs(lines, 'durationMs'))).toEqual([3, 1, 2, 4]);
    expect(ids(sortLogs(lines, 'durationMs', true))).toEqual([2, 1, 3, 4]);
    expect(ids(lines)).toEqual([1, 2, 3, 4]);
  });

  it('lists every field once, the important ones first and what all lines share last', () => {
    expect(columnsOf(lines)).toEqual(['level', 'path', 'durationMs', 'memory.rssBytes', 'gameTypes', 'release']);
    expect(columnsOf([])).toEqual([]);
  });

  it('leaves out columns that are empty in the shown lines, but keeps all when no line is shown', () => {
    expect(columnsOf(lines, [lines[2]])).toEqual(['level', 'durationMs']);
    expect(columnsOf(lines, [])).toEqual(columnsOf(lines));
  });

  it('treats null as empty', () => {
    expect(columnsOf(load('{"path":null,"port":1}'))).toEqual(['port']);
  });

  it('keeps the newest line first among equal ones, in both directions', () => {
    const same = load('{"level":"info"}', '{"level":"warn"}', '{"level":"info"}');
    expect(ids(sortLogs(same, 'level'))).toEqual([3, 1, 2]);
    expect(ids(sortLogs(same, 'level', true))).toEqual([2, 3, 1]);
  });

  it('sorts by the moment, also when a terminal line has only the time of day', () => {
    const mixed = load('[09:00:00] INFO: room.joined success {}', '{"time":"2020-01-01T23:00:00.000Z"}', '{"time":"unknown"}');
    expect(ids(sortLogs(mixed, 'time')).slice(0, 2)).toEqual([2, 1]);
  });

  it('does not mix up a field called type with the type of a line', () => {
    const typed = load('{"type":"b","event":"room.joined"}', '{"type":"a","event":"game.started"}');
    expect(ids(sortLogs(typed, 'type'))).toEqual([2, 1]);
    expect(ids(filterLogs(typed, { type: ['b'] }))).toEqual([1]);
    expect(ids(filterLogs(typed, { [TYPE]: ['game/run'] }))).toEqual([2]);
  });
});

describe('collapse', () => {
  const move = (roomId, more = {}) => JSON.stringify({ event: 'game.action', result: 'success', roomId, ...more });
  const sizes = (...lines) => collapse(load(...lines)).map(row => row.length);
  it('joins three or more moves in a row in one room', () => {
    expect(sizes(move('A'), move('A'), move('A'), move('B'), move('B'))).toEqual([3, 1, 1]);
  });
  it('joins a repeated problem but not two different ones', () => {
    const refusedMove = reason => move('A', { result: 'rejected', reason });
    expect(sizes(refusedMove('x'), refusedMove('x'), refusedMove('x'), refusedMove('y'))).toEqual([3, 1]);
  });
  it('leaves other lines alone', () => {
    expect(sizes(started, started, started, 'npm error 1', 'npm error 2', 'npm error 3')).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

it('groups lines, with the ones that have no value last', () => {
  expect(groupLogs(entries, 'roomId').map(([value, group]) => [value, group.length])).toEqual([['ZUX2', 2], ['', 2]]);
  expect(groupLogs(entries, 'level').map(([value]) => value)).toEqual(['error', 'info']);
  expect(groupLogs(entries, TYPE)).toHaveLength(4);
});

describe('timeBars', () => {
  const at = (...times) => load(...times.map(time => `{"level":"info","event":"server.started","time":"2026-12-25T${time}Z"}`));
  it('counts lines and problems per minute', () => {
    const lines = at('10:00:10', '10:00:50', '10:02:00');
    lines[1].severity = 'bad';
    const bars = timeBars(lines, lines);
    expect(bars.slice(-3).map(({ total, bad, no }) => [total, bad, no])).toEqual([[2, 1, 0], [0, 0, 0], [1, 0, 0]]);
    expect(bars).toHaveLength(30); // A short log leaves room on the left instead of drawing three huge bars.
  });
  it('covers the whole log even when fewer lines match, with longer steps for a long log', () => {
    const lines = at('10:00:00', '20:00:00');
    const bars = timeBars(lines, [lines[0]]);
    expect(bars.length).toBeGreaterThan(20);
    expect(bars.length).toBeLessThanOrEqual(61);
    expect(bars.reduce((sum, bar) => sum + bar.total, 0)).toBe(1);
    expect(lines[0].ms).toBeGreaterThanOrEqual(bars[0].from);
    expect(lines[0].ms).toBeLessThan(bars[0].to);
  });
  it('has no bars for lines without a time', () => {
    const plain = load('plain');
    expect(timeBars(plain, plain)).toEqual([]);
  });
});

it('lists every field of a line, nested ones by path', () => {
  expect(flatten({ level: 'info', memory: { rssBytes: 1 }, gameTypes: ['catan', 'marrakech'], limit: null })).toEqual([
    ['level', 'info'], ['memory.rssBytes', '1'], ['gameTypes', 'catan, marrakech'], ['limit', 'null'],
  ]);
});

it('writes a CSV when only one line has a field with a built-in name of JavaScript', () => {
  expect(toCsv(load('{"constructor":"x"}', '{"port":1}'))).toBe('\ufeff"constructor","port"\r\n"x",""\r\n"","1"');
});

it('writes a CSV that Excel reads as text, not as formulas', () => {
  const lines = load('{"event":"a","path":"=1+1"}', String.raw`{"event":"b \"quoted\"","roomId":"ZUX2"}`);
  expect(toCsv(lines)).toBe(`\ufeff"event","path","roomId"\r\n"a","'=1+1",""\r\n"b ""quoted""","","ZUX2"`);
});

it('guards every start that a spreadsheet can take for a formula', () => {
  for (const start of ['=', '+', '-', '@', '＝', '＋', '－', '＠', '\t', '\r', '\n']) {
    expect(toCsv(load(JSON.stringify({ event: `${start}1+1` }))), JSON.stringify(start)).toContain(`"'${start}1+1"`);
  }
});

it('writes only the given columns to a CSV, in the order of the lines', () => {
  const lines = load('{"event":"a","port":1,"reason":null}', '{"event":"b","port":2,"reason":"x"}');
  expect(toCsv(lines.toReversed(), ['reason', 'event'])).toBe('\ufeff"reason","event"\r\n"x","b"\r\n"","a"');
});

it('gives an AI the line, its error and what happened before it in the room', () => {
  const failed = created.replace('room.created', 'game.action')
    .replace('"success"', String.raw`"failed","err":{"stack":"TypeError: boom\n    at x.js:1"}`);
  const lines = load(started, created, refused, failed);
  const text = brief(lines[3], lines, 'The code needs a fix.');
  expect(text).toContain('game.action failed');
  expect(text).toContain('The code needs a fix.');
  expect(text).toContain('\n    at x.js:1');
  expect(text).toContain('game.started rejected incorrect_seated_player_count');
  expect(text).not.toContain('server.started');
});

describe('findIssues', () => {
  const crash = (gameType, message) => ({ level: 'error', event: 'game.action', result: 'failed', reason: 'engine_exception', gameType, err: { message } });
  const find = records => findIssues(addLogs(EMPTY_LOG, records).entries, ({ record }) => record.text ?? `${record.event} ${record.reason}`)
    .map(({ kind, lines }) => [kind, lines.map(({ id }) => id)]);
  it('puts the same problem under one heading, the latest first, and leaves out lines without one', () => {
    const seats = { event: 'game.started', result: 'rejected', reason: 'incorrect_seated_player_count' };
    expect(find([seats, crash('catan', 'boom'), { event: 'game.started', result: 'success' }, { ...seats, gameType: 'catan' }]))
      .toEqual([['no', [1, 4]], ['bad', [2]]]);
  });
  it('keeps errors with another message or from another game apart', () => {
    expect(find([crash('catan', 'boom'), crash('catan', 'other'), crash('marrakech', 'boom'), crash('catan', 'boom')]))
      .toEqual([['bad', [1, 4]], ['bad', [3]], ['bad', [2]]]);
  });
  it('asks for a look at blocked requests and at refusals that a working page should not cause', () => {
    const refusal = reason => ({ event: 'room.rejoined', result: 'rejected', reason });
    expect(find([{ level: 'warn', event: 'security.rate_limited', result: 'rejected' }, refusal('invalid_payload'), refusal('room_or_member_not_found'), refusal('not_host')]).map(([kind]) => kind))
      .toEqual(['no', 'warn', 'warn', 'warn']);
  });
  it('counts a crash once, although Node and npm print it again as plain lines', () => {
    const fatal = { level: 'fatal', event: 'server.fatal', result: 'failed', reason: 'uncaughtException' };
    const again = ['TypeError: boom', '    at x.js:1', 'npm error code 1', 'npm error command failed'].map(text => ({ text }));
    expect(find([fatal, ...again, { text: "==> Running 'npm start'" }, fatal, ...again])).toEqual([['bad', [1, 7]]]);
  });
  it('keeps plain errors that no crash explains, with one card for what npm prints', () => {
    const lines = ['error during build:', 'npm error code 1', 'npm error command failed', '==> Cloning', 'fatal: no such branch', 'npm error code 2'];
    expect(find(lines.map(text => ({ text })))).toEqual([['bad', [6]], ['bad', [5]], ['bad', [2]], ['bad', [1]]]);
  });
});

describe('roomLogs', () => {
  const line = (roomId, event, more) => ({ event, result: 'success', roomId, ...more });
  it('sorts lines into rooms, the newest room first, with its people in order of appearance', () => {
    const { entries: lines } = addLogs(EMPTY_LOG, [
      line(undefined, 'socket.connected', { playerId: 'a' }), line('ZUX2', 'room.created', { playerId: 'b' }), line('K7QD', 'room.created', { playerId: 'a' }),
      line('ZUX2', 'room.joined', { playerId: 'a' }), line('ZUX2', 'game.completed'), line('K7QD', 'room.destroyed'), line(undefined, 'ops.snapshot'),
    ]);
    const { rooms, outside } = roomLogs(lines);
    expect(rooms.map(({ id, people, closed, lines: own }) => [id, people, closed, own.map(entry => entry.id)])).toEqual([['K7QD', ['A'], true, [3, 6]], ['ZUX2', ['B', 'A'], false, [2, 4, 5]]]);
    expect(outside.map(entry => entry.id)).toEqual([1]);
  });
  it('does not make a room out of a link that no longer works', () => {
    const { rooms, outside } = roomLogs(addLogs(EMPTY_LOG, [line('OLD1', 'room.rejoined', { result: 'rejected', reason: 'room_or_member_not_found' })]).entries);
    expect([rooms.length, outside.length]).toEqual([0, 1]);
  });
  it('sees that a test room closed', () => {
    expect(roomLogs(addLogs(EMPTY_LOG, [line('ZUX2', 'dev.room_destroyed')]).entries).rooms[0].closed).toBe(true);
  });
});

describe('nearby', () => {
  const lines = addLogs(EMPTY_LOG, Array.from({ length: 40 }, (_, i) => ({ event: i % 4 === 3 ? 'ops.snapshot' : 'chat.message', roomId: i % 4 === 3 ? undefined : ['ZUX2', 'K7QD'][i % 2] }))).entries;
  it('gives ten lines before and five after in the same room', () => {
    const near = nearby(lines, lines[24]);
    expect(near.every(({ record }) => record.roomId === 'ZUX2')).toBe(true);
    expect([near.filter(({ id }) => id < 25).length, near.filter(({ id }) => id > 25).length]).toEqual([10, 5]);
  });
  it('gives lines from everywhere but no heartbeats when there is no room', () => {
    const ids = nearby([...lines, ...load(started).map(entry => ({ ...entry, id: 41 }))], { id: 41, record: {} }).map(({ id }) => id);
    expect(ids).toEqual([27, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41]);
  });
});
