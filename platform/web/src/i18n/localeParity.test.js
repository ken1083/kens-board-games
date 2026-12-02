import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getGameRegistry } from '../../../../shared/game-registry.js';

// A key missing from one locale does not show as a raw key: i18next silently falls back to
// English. This test compares the three catalogs directly so a gap fails here instead.
const LOCALES = ['en', 'zh-CN', 'zh-TW'];
const dir = new URL('./locales/', import.meta.url);
const PLURAL = /_(zero|one|two|few|many|other)$/; // en has _one/_other, Chinese only _other
const PLACEHOLDER = /\{\{\s*-?\s*([\w.]+)/g;

// Keys a locale deliberately leaves out, and why. Each entry is re-checked below.
const KNOWN_GAPS = {
    // games:<id>.brief is the P04-approved zh-TW/en copy (i18n-review/approved-copy.mjs); zh-CN is
    // the Chinese source. gameCopy.js shows <id>:rules.brief for games with a full rule catalog
    // (Battle Line, High Society) and the registry's Chinese rules.brief for Catan in zh-CN.
    'zh-CN': { games: ['battle-line.brief', 'catan.brief', 'high-society.brief'] },
};

function flatten(value, prefix = '', out = {}) {
    for (const [key, child] of Object.entries(value)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child, path, out);
        else out[path] = child;
    }
    return out;
}

const namespaces = readdirSync(new URL('en/', dir)).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5));
const catalog = Object.fromEntries(LOCALES.map(locale => [locale, Object.fromEntries(namespaces.map(ns =>
    [ns, flatten(JSON.parse(readFileSync(new URL(`${locale}/${ns}.json`, dir), 'utf8')))]))]));
const baseKeys = flat => new Set(Object.keys(flat).map(key => key.replace(PLURAL, '')));
const placeholders = value => [...new Set([...JSON.stringify(value).matchAll(PLACEHOLDER)].map(match => match[1]))].sort();
// Singular plural forms may drop {{count}} ("Last card"), so they are not compared exactly.
const SINGULAR = /_(zero|one|two)$/;

describe('locale catalogs stay in parity', () => {
    it('every locale has the same namespace files', () => {
        for (const locale of LOCALES) {
            const files = readdirSync(new URL(`${locale}/`, dir)).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5));
            expect(files.sort(), locale).toEqual([...namespaces].sort());
        }
    });

    it.each(namespaces)('%s: every key exists in every locale (plural forms grouped)', ns => {
        const union = new Set(LOCALES.flatMap(locale => [...baseKeys(catalog[locale][ns])]));
        for (const locale of LOCALES) {
            const present = baseKeys(catalog[locale][ns]);
            const allowed = new Set(KNOWN_GAPS[locale]?.[ns] ?? []);
            const missing = [...union].filter(key => !present.has(key) && !allowed.has(key));
            expect(missing, `${locale}/${ns}.json is missing keys`).toEqual([]);
        }
    });

    it.each(namespaces)('%s: no empty strings, same placeholders and same list lengths', ns => {
        const en = catalog.en[ns];
        for (const locale of LOCALES) {
            const flat = catalog[locale][ns];
            expect(Object.keys(flat).filter(key => flat[key] === ''), `${locale}/${ns}.json empty values`).toEqual([]);
            for (const [key, value] of Object.entries(flat)) {
                if (!(key in en) || SINGULAR.test(key)) continue;
                expect(placeholders(value), `${locale}/${ns}.json ${key} placeholders`).toEqual(placeholders(en[key]));
            }
            for (const [key, value] of Object.entries(en)) {
                if (Array.isArray(value) && Array.isArray(flat[key])) {
                    expect(flat[key].length, `${locale}/${ns}.json ${key} list length`).toBe(value.length);
                }
            }
        }
    });

    it('known gaps are still gaps and still have their documented source', () => {
        for (const [locale, byNamespace] of Object.entries(KNOWN_GAPS)) {
            for (const [ns, keys] of Object.entries(byNamespace)) {
                for (const key of keys) {
                    expect(baseKeys(catalog[locale][ns]).has(key), `${locale}/${ns}.json now has ${key}: remove it from KNOWN_GAPS`).toBe(false);
                }
            }
        }
        // zh-CN still shows a Chinese brief for each gap: the game's own catalog, else the registry.
        for (const key of KNOWN_GAPS['zh-CN'].games) {
            const gameId = key.slice(0, -'.brief'.length);
            const source = catalog['zh-CN'][gameId]?.['rules.brief'] ?? getGameRegistry(gameId)?.rules?.brief;
            expect(source, `zh-CN brief source for ${gameId}`).toMatch(/\p{Script=Han}/u);
        }
    });
});
