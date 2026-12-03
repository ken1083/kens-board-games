import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RulesText } from './RulesText.jsx';

it('emphasizes authored phrases while keeping resource glyphs accessible', () => {
    const html = renderToStaticMarkup(createElement(RulesText, { text: '花费 **1 {{wood}} 木**，不能撤回。' }));
    expect(html).toMatch(/<strong><span class="whitespace-nowrap">1 <svg[^>]*aria-label="木材"/);   // default labels follow the current language (zh-CN)
    expect(html).toContain('不能撤回。');
    expect(html).not.toContain('**');
});

it('keeps a count, a glyph and the following punctuation on one line', () => {
    const html = renderToStaticMarkup(createElement(RulesText, { text: 'trade 4 {{wood}} → 1 {{ore}}. 每个相邻的{{settlement}}。' }));
    expect(html).toMatch(/trade <span class="whitespace-nowrap">4 <svg.*?<\/svg><\/span> → <span class="whitespace-nowrap">1 <svg.*?<\/svg>\.<\/span>/);
    expect(html).toMatch(/每个相邻<span class="whitespace-nowrap">的<svg.*?<\/svg>。<\/span>/);
});

it('keeps HTML as text and preserves incomplete emphasis', () => {
    const html = renderToStaticMarkup(createElement(RulesText, { text: '<img src=x onerror=alert(1)> **未闭合' }));
    expect(html).toContain('&lt;img');
    expect(html).not.toContain('<img');
    expect(html).toContain('**未闭合');
});

it('uses the Catan resource and knight artwork at inline text size', () => {
    const html = renderToStaticMarkup(createElement(RulesText, {
        text: '{{wood}}{{brick}}{{sheep}}{{wheat}}{{ore}}{{knight}}',
    }));
    for (const mark of ['wood-logs', 'brick-1-2-3', 'sheep-terrain', 'wheat-field-stalks', 'ore-faceted-rock']) {
        expect(html).toContain(`data-res-glyph="${mark}"`);
    }
    expect(html).toContain('data-knight-symbol="card-center"');
    expect(html).toContain('height="1.1em"');
    expect(html).not.toContain('NaN');
});

it('uses explicit localized glyph labels in both ordinary and emphasized text', () => {
    for (const labels of [
        { wood: 'Wood', brick: 'Brick', sheep: 'Wool', wheat: 'Grain', ore: 'Ore' },
        { wood: '木材', brick: '磚塊', sheep: '羊毛', wheat: '小麥', ore: '礦石' },
    ]) {
        const html = renderToStaticMarkup(createElement(RulesText, {
            text: '{{wood}} **{{brick}} {{sheep}}** {{wheat}} {{ore}}', glyphLabels: labels,
        }));
        for (const label of Object.values(labels)) {
            expect(html).toContain(`aria-label="${label}"`);
            expect(html).toContain(`<title>${label}</title>`);
        }
    }
    const fallback = renderToStaticMarkup(createElement(RulesText, { text: '{{wood}}{{robber}}' }));
    expect(fallback).toContain('aria-label="木材"');
    expect(fallback).toContain('aria-label="强盗"');
});
