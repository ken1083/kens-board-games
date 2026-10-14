import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Card } from './Card.jsx';
import { Flag } from './Flag.jsx';

test('an actionable card is a named native button and a display card is not', () => {
    const card = { id: 'Black-3', suit: 'Black', value: 3 };
    const html = renderToStaticMarkup(React.createElement(Card, { card, onClick: () => {}, isSelected: true }));
    expect(html).toMatch(/^<button /);
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Black 3"');
    expect(html).toContain('aria-pressed="true"');
    expect(renderToStaticMarkup(React.createElement(Card, { card }))).not.toContain('<button');
});

test('unavailable hand cards cannot activate through native keyboard controls', () => {
    const html = renderToStaticMarkup(React.createElement(Card, { card: { name: 'SCOUT', type: 'GUILE' }, onClick: () => {}, disabled: true }));
    expect(html).toMatch(/^<button /);
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-label="SCOUT"');
});

test('a flag exposes its number and selected state to keyboard users', () => {
    const html = renderToStaticMarkup(React.createElement(Flag, { index: 2, status: 'UNCLAIMED', onClick: () => {}, isSelected: true, disabled: true }));
    expect(html).toMatch(/^<button /);
    expect(html).toContain('aria-label="旗帜 3"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('disabled=""');
});
