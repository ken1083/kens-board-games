import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACTION_TYPES } from '../../../../games/battle-line/shared/constants.js';
import { ACTIONS as catan } from '../../../../games/catan/shared/constants.js';
import { ACTIONS as forSale } from '../../../../games/for-sale/shared/constants.js';
import { ACTIONS as highSociety } from '../../../../games/high-society/shared/constants.js';
import { ACTIONS as noThanks } from '../../../../games/no-thanks/shared/constants.js';
import { createOperationalCounters } from '../../../server/src/utils/operationalMetrics.js';
import { CLIENT_EVENTS } from '@shared/events.js';
import { translate } from '../i18n/runtime.js';
import { EMPTY_LOG, LOG_LEVELS, LOG_TYPES, addLogs, findIssues, flatten, parseLogs } from '../lib/dev/serverLogs.js';
import { categories, events, fields, levels, meanings, moves, reasonOf, reasons, samples, say, sentence, types, ui } from './devLogsCopy.js';
import DevLogsManual from './DevLogsManual.jsx';
import { features, fieldGroups, gameErrorKeys, guide } from './devLogsManualCopy.js';

const server = new URL('../../../server/src/', import.meta.url);
const source = readdirSync(server, { recursive: true }).filter(file => /(?<!\.test)\.c?js$/.test(file))
  .map(file => readFileSync(new URL(file.replaceAll('\\', '/'), server), 'utf8')).join('\n');
const quoted = (pattern, code = source) => [...new Set([...code.matchAll(pattern)].flatMap(match => [...match[0].matchAll(/'([a-z_]+(?:\.[a-z_]+)?)'/g)].map(([, value]) => value)))];
// These two games have no list of moves, so they are read from the code.
const movesInCode = game => [...readFileSync(new URL(`../../../games/${game}/backend/engine.js`, server), 'utf8').matchAll(/(?:action\.type [!=]==|case) '([A-Z_]+)'/g)].map(([, name]) => name);
const missing = (names, copy) => names.filter(name => !copy[name]);

describe('server log copy', () => {
  it('has a type and a sentence for every event the server logs', () => {
    const logged = quoted(/event: [^,}]+/g).filter(name => name.includes('.'));
    expect(logged.length).toBeGreaterThan(40);
    expect(logged.filter(name => !Object.values(LOG_TYPES).flat().includes(name))).toEqual([]);
    expect(missing(logged, events)).toEqual([]);
  });
  it('explains every reason the server gives', () => {
    // Room handlers log the `code` that RoomManager returns.
    const given = [...quoted(/\b(?:reason|scope): [^,}]+|destroyDevRoom\([^)]+\)/g),
      ...quoted(/\bcode: [^,}]+/g, readFileSync(new URL('core/RoomManager.js', server), 'utf8'))];
    expect(given.length).toBeGreaterThan(40);
    expect(missing(given, reasons)).toEqual([]);
  });
  it('names every type and move', () => {
    expect(missing(Object.keys(LOG_TYPES), types)).toEqual([]);
    expect(missing(Object.keys(LOG_TYPES).map(type => type.split('/')[0]), categories)).toEqual([]);
    expect(missing([ACTION_TYPES, catan, forSale, highSociety, noThanks].flatMap(Object.values), moves)).toEqual([]);
    for (const [game, count] of [['marrakech', 4], ['treasure-hunt', 6]]) {
      expect(movesInCode(game).length, game).toBeGreaterThanOrEqual(count);
      expect(missing(movesInCode(game), moves), game).toEqual([]);
    }
  });
  it('has all three languages, each in its own script', () => {
    const manual = [
      ...Object.values(features).flatMap(([title, items]) => [title, ...items.flat()]),
      ...fieldGroups.flatMap(([title, group]) => [title, ...Object.values(group).flatMap(([note, values]) => [note, ...(typeof values === 'object' ? Object.values(values) : [])])]),
    ];
    const all = [ui, samples, categories, types, levels, fields, events, reasons, meanings, moves, guide, manual].flatMap(Object.values)
      .flatMap(text => (Array.isArray(text) ? [text] : Object.values(text)));
    for (const text of all) {
      expect(text, text[0]).toHaveLength(3);
      expect(text.every(value => /\S/.test(value)), text[0]).toBe(true);
      // Every language fills in the same values.
      const values = text.map(value => [...value.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).filter(name => name !== 's').sort().join());
      expect(new Set(values).size, text[0]).toBe(1);
    }
    expect(all.map(text => text[1]).join('')).not.toMatch(/[這個們開關閉設遊戲層級連線斷網絡錯誤間問題頁檔總數時請發訊號]/);
    expect(all.map(text => text[2]).join('')).not.toMatch(/[这个们开关闭设游戏层级连线断网络错误间问题页档总数时请发讯号]/);
  });
  it('explains every field in the guide, and every value the server can write', () => {
    const guided = Object.assign({}, ...fieldGroups.map(([, group]) => group));
    expect(Object.keys(guided).sort()).toEqual(Object.keys(fields).sort());
    const texts = Object.keys(samples).map(name => readFileSync(new URL(`../lib/dev/logSamples/${name}.txt`, import.meta.url), 'utf8'));
    const seen = parseLogs(texts.join('\n')).flatMap(record => flatten(record));
    expect(missing([...new Set(seen.map(([key]) => key.split('.')[0]))], guided)).toEqual([]);

    const inCode = key => quoted(new RegExp(`\\b${key}: (?:[a-zA-Z.]+ \\? )?'[a-zA-Z_]+'(?: : '[a-z_]+')?`, 'g'));
    for (const key of ['result', 'effect', 'creation', 'joinType', 'leaveType', 'sessionState', 'roomEffect', 'completionSource', 'action', 'storage', 'previousState']) {
      expect(inCode(key).length, key).toBeGreaterThan(0);
      expect(missing(inCode(key), guided[key][1]), key).toEqual([]);
    }
    // Values from other places: constants, statuses that a variable holds, and the names of nested fields.
    expect(missing(LOG_LEVELS, guided.level[1])).toEqual([]);
    expect(Object.keys(guided.clientEvent[1]).sort()).toEqual(Object.keys(CLIENT_EVENTS).sort());
    expect(Object.keys(guided.counters[1]).sort()).toEqual(flatten(createOperationalCounters()).map(([key]) => key).sort());
    for (const key of ['roomStatus', 'persistence', 'signal', 'environment', 'missingMethod', 'scope', 'statusCode']) {
      expect(missing([...new Set(seen.filter(([name]) => name === key).map(([, value]) => value))], guided[key][1]), key).toEqual([]);
    }
    for (const key of ['memory', 'eventLoopDelayMs', 'err', 'settings']) {
      expect(missing([...new Set(seen.filter(([name]) => name.startsWith(`${key}.`)).map(([name]) => name.slice(key.length + 1)))], guided[key][1]), key).toEqual([]);
    }
  });
  it('opens the guide in every language, on its first page or at a field', () => {
    for (const [locale, move] of [['en', 'roll the dice'], ['zh-CN', '掷骰子'], ['zh-TW', '擲骰子']]) {
      const page = at => renderToStaticMarkup(createElement(DevLogsManual, { locale, at }));
      expect(page('')).toContain(say(locale, ui.issuesTab));
      expect(page('actionType')).toContain(move);
      expect(page('')).not.toMatch(/undefined|\{\w+\}/);
      expect(page('actionType')).not.toMatch(/undefined|\{\w+\}/);
    }
  });
  it('has the text of every code a game answers a refused move with', () => {
    expect(Object.keys(gameErrorKeys).length).toBeGreaterThan(60);
    for (const [code, key] of Object.entries(gameErrorKeys)) {
      for (const locale of ['en', 'zh-CN', 'zh-TW']) expect(translate(key, locale), `${code} ${locale}`).not.toMatch(/errors\.|\{\{/);
    }
  });
  it('fills in values per language', () => {
    expect(say('en', ui.lines, { n: 1 })).toBe('1 line');
    expect(say('en', ui.lines, { n: 2 })).toBe('2 lines');
    expect(say('zh-TW', ui.lines, { n: 2 })).toBe('2 條');
    expect(say('fr', ui.paste)).toBe('Paste');
  });
  it('turns a line into a sentence', () => {
    const cn = (record, severity) => sentence('zh-CN', { record, severity }, '卡坦岛');
    expect(cn({ event: 'game.action', result: 'success', actionType: 'ROLL_DICE' })).toBe('掷骰子');
    expect(cn({ event: 'game.action', result: 'rejected', actionType: 'ROLL_DICE' })).toBe('没能掷骰子');
    expect(cn({ event: 'game.action', result: 'success', actionType: 'NEW_MOVE' })).toBe('NEW_MOVE');
    expect(cn({ event: 'room.seat_changed', result: 'success', action: 'take', seatIndex: 0 })).toBe('坐到 1 号位');
    expect(cn({ event: 'room.seat_changed', result: 'success', action: 'leave', seatIndex: 0 })).toBe('离开了 1 号位');
    expect(cn({ event: 'persistence.loaded', result: 'missing' })).toBe('没有要恢复的房间');
    expect(cn({ event: 'game_engine.rejected', result: 'rejected' })).toBe('有一个游戏载入失败：卡坦岛');
    expect(cn({ event: 'ops.snapshot', liveSockets: 2, roomsTotal: 1, memory: { rssBytes: 96 * 1048576 } })).toBe('心跳：2 个连接，1 个房间，内存 96 MB');
    expect(cn({ event: 'something.new' })).toBe('something.new');
    expect(cn({ text: 'npm error' })).toBe('npm error');
  });
  it('shows a name it does not know as it is, even a built-in one of JavaScript', () => {
    for (const name of ['constructor', '__proto__', 'toString']) {
      expect(sentence('en', { record: { event: name } })).toBe(name);
      expect(sentence('zh-CN', { record: { event: 'game.action', result: 'success', actionType: name } })).toBe(name);
      expect(reasonOf('en', { reason: name })).toBe(name);
      expect([levels[name], meanings[name], fields[name]]).toEqual([undefined, undefined, undefined]);
    }
  });
  it('gives the reason, the limit that was passed, or the code when it has no text yet', () => {
    expect(reasonOf('zh-CN', { reason: 'rule_rejected' })).toBe('不符合规则');
    expect(reasonOf('zh-CN', { scope: 'join_session', limit: 20 })).toBe('一分钟超过 20 次加入请求');
    expect(reasonOf('zh-CN', { reason: 'new_reason' })).toBe('new_reason');
    expect(reasonOf('zh-CN', {})).toBe('');
  });
});

// The options of the server's dev script, without the colours, which copied text does not have.
const terminal = createRequire(new URL('../package.json', server))('pino-pretty').prettyFactory({
  colorize: false, singleLine: true, translateTime: 'SYS:HH:MM:ss', messageFormat: '{event} {result}', ignore: 'service,environment,release,instanceId,socketId,event,result',
});
describe('log samples', () => {
  const folder = new URL('../lib/dev/logSamples/', import.meta.url);
  it('names every sample', () => {
    expect(readdirSync(folder).sort()).toEqual(Object.keys(samples).map(name => `${name}.txt`).sort());
  });
  it.each(Object.entries({ game: 0, gameError: 1, crash: 1, start: 1, blocked: 0, rare: 7 }))('reads every line of %s and finds %i errors to fix', (name, errors) => {
    const raw = readFileSync(new URL(`${name}.txt`, folder), 'utf8');
    const pasted = raw.split(/\r?\n/).map(line => `[1] ${terminal(line.slice(Math.max(0, line.indexOf('{'))))}`.trimEnd().replaceAll('\n', '\n[1] ')).join('\n');
    const [fromRender, fromTerminal] = [raw, pasted].map(text => {
      const { entries } = addLogs(EMPTY_LOG, parseLogs(text));
      expect(entries.filter(({ type, record }) => type === 'other/line' && !record.text)).toEqual([]);
      return findIssues(entries, ({ record }) => sentence('en', { record }) + reasonOf('en', record)).filter(({ kind }) => kind === 'bad')
        .map(({ lines }) => [lines.length, lines[0].record.event, lines[0].record.err?.stack]);
    });
    expect(fromRender).toHaveLength(errors);
    expect(fromTerminal).toEqual(fromRender);
  });
});
