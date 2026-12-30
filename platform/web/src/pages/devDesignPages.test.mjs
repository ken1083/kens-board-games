import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { designPages } from './devDesignPages.js';

const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const paths = designPages.map(page => page.path);

test('lists every /dev-ui route the app registers', () => {
    const routes = [...app.matchAll(/path="(\/dev-ui\/[^"]+)"/g)].map(match => match[1]);
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.filter(route => !paths.includes(route))).toEqual([]);
});

test('lists no page that has no route', () => {
    expect(paths.filter(path => !app.includes(`path="${path}"`))).toEqual([]);
});

test('names and describes every page in all three languages', () => {
    for (const page of designPages) {
        for (const field of ['name', 'hint']) {
            for (const locale of ['en', 'zh-CN', 'zh-TW']) expect(page[field][locale], `${page.path} ${field} ${locale}`).toMatch(/\S/);
        }
    }
});
