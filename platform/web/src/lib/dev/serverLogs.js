// Server log lines (one JSON object each, see platform/server/src/utils/logger.js) for the DEV-only /dev/logs page.

/** `category/type`: the events in it. The names are in pages/devLogsCopy.js. */
export const LOG_TYPES = {
  'game/act': ['game.action'],
  'game/run': ['game.started', 'game.restarted', 'game.ended', 'game.completed'],
  'game/late': ['game.timeout'],
  'room/move': ['room.joined', 'room.left'],
  'room/open': ['room.created', 'room.destroyed'],
  'room/seat': ['room.seat_changed'],
  'room/set': ['room.renamed', 'room.settings_changed', 'room.host_transferred'],
  'conn/link': ['socket.connected', 'socket.disconnected'],
  'conn/back': ['room.player_offline', 'room.rejoined'],
  'conn/tab': ['session.takeover'],
  'chat/msg': ['chat.message'],
  'security/rate': ['security.rate_limited'],
  'security/door': ['socket.connection_rejected', 'socket.authentication_rejected', 'socket.event_rejected'],
  'server/boot': ['server.started', 'server.stop_requested', 'server.stopped', 'server.fatal'],
  'server/beat': ['ops.snapshot'],
  'server/load': ['game_engines.loaded', 'game_engine.rejected'],
  'server/save': ['persistence.configured', 'persistence.loaded', 'persistence.recovered', 'persistence.room_skipped', 'persistence.write_failed', 'persistence.shutdown_write_failed'],
  'server/err': ['http.request_failed', 'socket.handler_failed', 'game_state.rejected'],
  'dev/test': ['dev.state_seeded', 'dev.room_destroyed'],
  'other/line': [],
};
// `__proto__: null` here and in devLogsCopy.js: a player can send a move called "constructor", which every other object has.
const typeOf = { __proto__: null, ...Object.fromEntries(Object.entries(LOG_TYPES).flatMap(([type, events]) => events.map(event => [event, type]))) };
export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug'];

// `npm run dev` prints "[time] LEVEL: event result {other fields}" through pino-pretty (platform/server/package.json).
const PRETTY = /\[([\d:]+)\] ([A-Z]+): (\S+) (\S*)/;

// The page uses these as text, but a pasted line can hold anything.
const TEXT_FIELDS = ['time', 'level', 'event', 'result', 'playerId', 'roomId', 'gameType', 'actionType', 'action', 'reason', 'scope', 'errorCode', 'text', 'msg'];
const toText = (object, key) => { if (object?.[key] != null && typeof object[key] !== 'string') object[key] = JSON.stringify(object[key]); };

// Render may put a prefix before the JSON. Any other line stays as plain text.
function parseLine(line) {
  const [, prefix, json] = line.match(/^([^{]*)(.*)/);
  const [, time, level, event, result] = prefix.match(PRETTY) ?? [];
  const pretty = event && { time, level: level.toLowerCase(), event, result };
  try {
    const record = { ...pretty, ...JSON.parse(json) };
    TEXT_FIELDS.forEach(key => toText(record, key));
    toText(record.err, 'stack');
    flatten(record); // Throws when the line is nested too deep to show.
    return record;
  } catch { return pretty ?? { text: line }; }
}

/** The error that pino-pretty prints below a line, from "    err: {" to "    }", and where it ends. */
function errorBelow(lines, start) {
  const bare = index => lines[index]?.replace(/^\[\d+\] /, '');
  if (bare(start) !== '    err: {') return undefined;
  const err = { stack: '' };
  let key = 'stack';
  let end = start + 1;
  for (; bare(end)?.startsWith('      '); end++) {
    const [, name, value] = bare(end).match(/^ {6}"(\w+)": ?(.*?),?$/) ?? [];
    if (name) {
      key = name;
      try { err[key] = JSON.parse(value); } catch { err[key] = value; }
    } else err[key] = [err[key], bare(end).slice(10)].filter(Boolean).join('\n');
  }
  toText(err, 'stack');
  return bare(end) === '    }' ? { err, end } : undefined;
}

export function parseLogs(text) {
  const lines = text.split(/\r?\n/).filter(line => line.trim());
  const records = [];
  for (let index = 0; index < lines.length; index++) {
    const record = parseLine(lines[index]);
    records.push(record);
    const below = record.event && errorBelow(lines, index + 1);
    if (below) {
      record.err = below.err;
      index = below.end;
    }
  }
  return records;
}

// Refused actions are logged at info or debug level, so the level alone misses them.
function severityOf({ level, result, text }) {
  // "found 0 errors" is good news, but "v8.4.0 error" is not.
  if (result === 'failed' || level === 'error' || level === 'fatal' || /error|fatal/i.test((text ?? '').replace(/(?<![\w.])(?:0|no) (?:fatal )?errors?\b/gi, ''))) return 'bad';
  if (level === 'warn') return 'warn';
  return result === 'rejected' ? 'no' : '';
}

const letter = index => String.fromCharCode(65 + index % 26) + (index < 26 ? '' : Math.floor(index / 26) + 1);
// 1970 to 9999: a date field cannot hold a later year, and converting the last possible date throws.
const momentOf = text => { const ms = Date.parse(text); return ms > 0 && ms < 253_402_300_800_000 ? ms : undefined; };
const HOUR = 3_600_000;
/**
 * The moment of each record. The local terminal prints only the time of day, so the days are counted back from now:
 * a time that is later than the one after it is from the day before. An hour of slack is for a clock that was set back.
 */
function momentsOf(records) {
  const day = new Date();
  let next = day.getTime();
  return records.toReversed().map(({ time }) => {
    if (!/^\d+:/.test(time)) return momentOf(time);
    const onDay = () => momentOf(`${day.toDateString()} ${time}`);
    if (onDay() > next + HOUR) day.setDate(day.getDate() - 1);
    const ms = onDay();
    next = ms ?? next;
    return ms;
  }).reverse();
}

export const EMPTY_LOG = { entries: [], players: new Map(), lastId: 0 };

/** Append records and keep the newest `keep`. Ids and player letters stay the same when old lines go. */
export function addLogs({ entries, players, lastId }, records, keep = Infinity) {
  const names = new Map(players);
  const moments = momentsOf(records);
  const added = records.map((record, index) => {
    const { playerId, event } = record;
    if (playerId && !names.has(playerId)) names.set(playerId, letter(names.size));
    return { id: ++lastId, record, ms: moments[index], type: typeOf[event] ?? 'other/line', severity: severityOf(record), player: names.get(playerId), cells: { __proto__: null, ...Object.fromEntries(flatten(record)) } };
  });
  return { entries: [...entries, ...added].slice(-keep), players: names, lastId };
}

/** Every field as [path, text], such as ['memory.rssBytes', '92274688']. */
export const flatten = (record, path = '') => Object.entries(record).flatMap(([key, value]) => {
  if (Array.isArray(value)) return [[path + key, value.join(', ')]];
  return value && typeof value === 'object' ? flatten(value, `${path}${key}.`) : [[path + key, String(value)]];
});

const HEARTBEAT = 'server/beat';
/** The key of the type that this page gives a line. The space keeps it apart from a field called "type". */
export const TYPE = ' type';
/** What a line has in one field, such as 'roomId' or 'memory.rssBytes'; '' when it has nothing there. */
export const valueOf = ({ type, record, cells }, key) => (key === TYPE ? type : record[key] === null ? '' : cells[key] ?? '');
/**
 * `textOf` returns what the page shows for a line, so a search finds that too.
 * `lists` holds the chosen values of `TYPE` or a field ('' for lines without it); an empty list lets every line through.
 */
export function filterLogs(entries, { query = '', problems, heartbeats, fields = [], ...lists }, textOf = () => '') {
  const needle = query.trim().toLowerCase();
  return entries.filter(entry => (heartbeats || lists[TYPE]?.includes(HEARTBEAT) || entry.type !== HEARTBEAT)
    && (!problems || entry.severity)
    && Object.entries(lists).every(([key, values]) => !values?.length || values.includes(valueOf(entry, key)))
    && fields.every(({ key, value, not }) => (entry.cells[key] === value) !== Boolean(not))
    && (!needle || `${textOf(entry)} ${JSON.stringify(entry.record)}`.toLowerCase().includes(needle)));
}

const MINUTE = 60_000;
/** A time as a datetime-local input holds it: local, to the minute, such as 2026-12-30T10:05. */
export const minuteOf = ms => new Date(ms - new Date(ms).getTimezoneOffset() * MINUTE).toISOString().slice(0, 16);
/** The lines from one minute to another, both included. Either one may be empty. */
export function inTime(entries, range) {
  if (!range) return entries;
  const { from, to } = range;
  return entries.filter(({ ms }) => (!from || ms >= Date.parse(from)) && (!to || ms < Date.parse(to) + MINUTE));
}

// What makes neighbouring lines one row: the same problem again, or moves in one room.
const rowKey = ({ id, severity, record }) => {
  if (severity) return ['event', 'reason', 'scope', 'errorCode', 'actionType', 'playerId', 'roomId', 'text'].map(key => record[key]).join() + (record.err?.message ?? '');
  return record.event === 'game.action' ? record.roomId : id;
};
/** Rows of one line, or of three or more that belong together. */
export function collapse(entries) {
  const rows = [];
  for (const entry of entries) {
    if (rows.length && rowKey(rows.at(-1)[0]) === rowKey(entry)) rows.at(-1).push(entry);
    else rows.push([entry]);
  }
  return rows.flatMap(row => (row.length < 3 ? row.map(entry => [entry]) : [row]));
}

/** [value, entries] pairs by `TYPE` or a record field. Lines without a value come last. */
export function groupLogs(entries, key) {
  const groups = new Map();
  for (const entry of entries) {
    const value = valueOf(entry, key);
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(entry);
  }
  return [...groups].sort(([a], [b]) => !a - !b || (key === 'level' ? LOG_LEVELS.indexOf(a) - LOG_LEVELS.indexOf(b) : 0));
}

const FIRST = ['time', 'level', 'event', 'result', 'reason', 'roomId', 'playerId', 'gameType', 'actionType'];
const LAST = ['service', 'environment', 'release', 'instanceId'];
/**
 * Every field that is not empty in the `shown` lines: the usual ones first, and last the ones that are the same in every line.
 * With no line shown all fields stay, because a filter is changed in the title of its column.
 */
export function columnsOf(entries, shown = entries) {
  const place = key => (FIRST.includes(key) ? FIRST.indexOf(key) - FIRST.length : LAST.indexOf(key) + 1);
  return [...new Set(entries.flatMap(({ cells }) => Object.keys(cells)))]
    .filter(key => (shown.length ? shown : entries).some(entry => valueOf(entry, key)))
    .sort((a, b) => place(a) - place(b));
}

const collator = new Intl.Collator(undefined, { numeric: true });
/** Numbers by size, other text by the alphabet. */
export const compareValues = (a, b) => Number(a) - Number(b) || collator.compare(a, b);
/** A sorted copy. In both directions lines without a value stay last, and equal ones have the newest first. */
export const sortLogs = (entries, key, down) => entries.toSorted((one, other) => {
  const [a, b] = [one, other].map(entry => (key === 'time' && entry.ms) || valueOf(entry, key));
  return !a - !b || (down ? compareValues(b, a) : compareValues(a, b)) || other.id - one.id;
});

// Refusals that a working page should not cause.
const UNEXPECTED = ['invalid_payload', 'room_or_member_not_found'];
/** The same problem under one heading, the latest first. `kind` is a severity; `textOf` returns what the page calls a line. */
export function findIssues(entries, textOf) {
  const issues = new Map();
  let repeats; // Plain lines that print the problem above them again: Node and npm do so after a crash.
  for (const entry of entries) {
    const { severity, record: { event, gameType, reason, err, text } } = entry;
    if (!text || text.includes('==>')) repeats = event === 'server.fatal' ? /./ : undefined;
    if (!severity || (text && repeats?.test(text))) continue;
    if (/npm err/i.test(text)) repeats = /npm err/i;
    // The same crash text in two games is two bugs. A refusal is the same in every game.
    const key = [severity, textOf(entry), err?.message, severity === 'bad' && gameType].join('|');
    if (!issues.has(key)) issues.set(key, { kind: UNEXPECTED.includes(reason) && severity === 'no' ? 'warn' : severity, lines: [] });
    issues.get(key).lines.push(entry);
  }
  return [...issues.values()].sort((a, b) => b.lines.at(-1).id - a.lines.at(-1).id);
}

// A link to a closed room logs its code too, but there is no such room.
const roomOf = ({ record }) => (['room_not_found', 'room_or_member_not_found'].includes(record.reason) ? undefined : record.roomId);
/** Every room, the newest first, and the lines outside them. */
export function roomLogs(entries) {
  const rooms = new Map();
  const outside = [];
  for (const entry of entries) {
    const id = roomOf(entry);
    if (id) {
      if (!rooms.has(id)) rooms.set(id, { id, lines: [] });
      rooms.get(id).lines.push(entry);
    } else if (entry.type !== HEARTBEAT) outside.push(entry);
  }
  return {
    outside,
    rooms: [...rooms.values()].reverse().map(({ id, lines }) => ({
      id, lines,
      people: [...new Set(lines.map(({ player }) => player).filter(Boolean))],
      closed: lines.some(({ record }) => ['room.destroyed', 'dev.room_destroyed'].includes(record.event)),
    })),
  };
}

/** What happened around a line: up to ten lines before it and five after, in the same room. */
export function nearby(entries, entry) {
  const roomId = roomOf(entry);
  const lines = entries.filter(({ id, type, record }) => id === entry.id || (type !== HEARTBEAT && (!roomId || record.roomId === roomId)));
  return [...lines.filter(({ id }) => id < entry.id).slice(-10), ...lines.filter(({ id }) => id >= entry.id).slice(0, 6)];
}

const MIN_BARS = 30;
const MAX_BARS = 60;
const STEPS = [1, 5, 15, 30, 60, 180, 360, 720, 1440].map(minutes => minutes * 60_000);
/** Bars over the time of all `entries`, counting the `matching` ones. */
export function timeBars(entries, matching) {
  const times = entries.filter(entry => entry.ms).map(entry => entry.ms).sort((a, b) => a - b);
  if (!times.length) return [];
  const span = times.at(-1) - times[0];
  const step = STEPS.find(size => span / size < MAX_BARS) ?? Math.ceil(span / MAX_BARS);
  const end = Math.floor(times.at(-1) / step) * step;
  const start = Math.min(Math.floor(times[0] / step) * step, end - (MIN_BARS - 1) * step);
  const bars = Array.from({ length: (end - start) / step + 1 },
    (_, index) => ({ from: start + index * step, to: start + (index + 1) * step, total: 0, bad: 0, no: 0 }));
  for (const { ms, severity } of matching) {
    if (!ms) continue;
    const bar = bars[Math.floor((ms - start) / step)];
    bar.total++;
    if (severity) bar[severity === 'bad' ? 'bad' : 'no']++;
  }
  return bars;
}

/** One row per line, with every field or only the given `columns`. */
export function toCsv(entries, columns = [...new Set(entries.flatMap(({ cells }) => Object.keys(cells)))]) {
  // Excel can run a cell with one of these starts as a formula (OWASP, CSV injection). The BOM makes it read UTF-8.
  const cell = value => `"${value.replace(/^[=+\-@＝＋－＠\t\r\n]/, "'$&").replaceAll('"', '""')}"`;
  return `\ufeff${[columns, ...entries.map(entry => columns.map(column => valueOf(entry, column)))].map(row => row.map(cell).join(',')).join('\r\n')}`;
}

const summary = ({ record }) => [record.time, record.playerId, record.event ?? record.text, record.result, record.actionType, record.reason].filter(Boolean).join(' ');
/** A line for an AI assistant: what it means, its error, every field, and what happened around it. */
export const brief = (entry, entries, meaning) => [
  summary(entry), meaning, entry.record.err?.stack, JSON.stringify(entry.record, null, 2), `Around it:\n${nearby(entries, entry).map(summary).join('\n')}`,
].filter(Boolean).join('\n\n');
