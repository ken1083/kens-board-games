import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEV_CARDS } from '../../shared/constants.js';
import { DevCardFace } from './DevCard.jsx';
import { ResourceCardFace } from './ResourceCard.jsx';
import { ResGlyph } from './resources.jsx';

const render = (Component, props) =>
    renderToStaticMarkup(createElement(Component, props));

describe('Catan card face SVG motifs', () => {
    it('keeps brick in 1-2-3 rows', () => {
        const svg = render(ResourceCardFace, { resource: 'BRICK', showLabel: false });

        expect(svg).toContain('data-brick-layout="1-2-3"');
        expect(svg.match(/data-brick-row="1"/g)).toHaveLength(1);
        expect(svg.match(/data-brick-row="2"/g)).toHaveLength(1);
        expect(svg.match(/data-brick-row="3"/g)).toHaveLength(1);
    });

    it('uses a centered two-row wood-log bundle', () => {
        const svg = render(ResourceCardFace, { resource: 'WOOD', showLabel: false });

        expect(svg).toContain('data-wood-log-layout="2-row"');
        expect(svg.match(/data-wood-row="/g)).toHaveLength(2);
        expect(svg).toContain('data-wood-row="1"');
        expect(svg).toContain('data-wood-row="2"');
        expect(svg).toContain('transform="translate(-1.5 -6)"');
        expect(svg).toContain('transform="translate(0 -6)"');
    });

    it('uses the terrain sheep silhouette for wool', () => {
        const svg = render(ResourceCardFace, { resource: 'SHEEP', showLabel: false });

        expect(svg.match(/data-terrain-sheep=/g)).toHaveLength(2);
        expect(svg.match(/M -10 0 q -3 -1 -3 -4/g)).toHaveLength(2);
    });

    it('uses a clean faceted rock for ore', () => {
        const svg = render(ResourceCardFace, { resource: 'ORE', showLabel: false });

        expect(svg).toContain('data-ore-symbol="faceted-rock"');
        expect(svg).not.toContain('M -2 -10 L 2 -3 L -1 4 L -5 -3 Z');
        expect(svg).not.toContain('M 7 -6 L 10 0 L 6 5 L 3 0 Z');
    });

    it('uses the approved card-and-terrain motifs for resource glyphs', () => {
        const wood = render(ResGlyph, { resource: 'WOOD' });
        const brick = render(ResGlyph, { resource: 'BRICK' });
        const sheep = render(ResGlyph, { resource: 'SHEEP' });
        const wheat = render(ResGlyph, { resource: 'WHEAT' });
        const ore = render(ResGlyph, { resource: 'ORE' });

        expect(wood).toContain('data-res-glyph="wood-logs"');
        expect(wood).toContain('data-wood-arrangement="resource-card-2-3"');
        expect(wood.match(/data-wood-row="/g)).toHaveLength(2);
        expect(wood.match(/data-wood-log="/g)).toHaveLength(5);
        expect(wood).toContain('transform="translate(0 -2.4)"');
        expect(wood).toContain('transform="translate(0 2.4)"');
        expect(brick).toContain('data-res-glyph="brick-1-2-3"');
        expect(brick.match(/data-brick="/g)).toHaveLength(6);
        expect(sheep).toContain('data-res-glyph="sheep-terrain"');
        expect(sheep).toContain('data-sheep-head="oval"');
        expect(sheep).toContain('d="M-6 5 V9 M5 5 V9"');
        expect(sheep).not.toContain('M-1 5 V9');
        expect(wheat).toContain('data-res-glyph="wheat-field-stalks"');
        expect(wheat.match(/data-wheat-stalk="/g)).toHaveLength(3);
        expect(ore).toContain('data-res-glyph="ore-faceted-rock"');
        expect(ore.match(/data-ore-facet="/g)).toHaveLength(4);
        expect(ore).not.toContain('data-ore-highlight="diamond"');
        expect([wood, brick, sheep, wheat, ore].every(svg => svg.includes('data-glyph-center="0"'))).toBe(true);
    });

    it('uses a five-point star for victory points', () => {
        const svg = render(DevCardFace, { type: DEV_CARDS.VP, showLabel: false });

        expect(svg).toContain('data-vp-symbol="star"');
        expect(svg).toContain('transform="translate(0 2)"');
        expect(svg).toContain('points="30,20 35,33 49,33 37.5,41.5 42,55 30,47 18,55 22.5,41.5 11,33 25,33"');
        expect(svg).not.toContain('<circle');
    });

    it('uses the approved pickup-hand motif for monopoly', () => {
        const svg = render(DevCardFace, { type: DEV_CARDS.MONOPOLY, showLabel: false });

        expect(svg).toContain('data-monopoly-symbol="copied-card-pickup-hand"');
        expect(svg).toContain('data-neutral-card="four-card-pack"');
        expect(svg).toContain('transform="translate(0 -10)"');
        expect(svg).toContain('data-hand="copied-from-card-pickup" transform="translate(7 10) scale(.1)"');
        expect(svg).toContain('data-hand-part="remaining-three-fingers"');
        expect(svg).toContain('M272.824 24.318');
        expect(svg).not.toContain('M 24 36 l -4 -1 l 1 4 Z');
        expect(svg.match(/data-card="[1-4]"/g)).toHaveLength(4);
    });

    it('uses a wooden road bundle in the approved current arrangement', () => {
        const svg = render(DevCardFace, { type: DEV_CARDS.ROAD_BUILDING, showLabel: false });

        expect(svg).toContain('data-road-symbol="bag-and-roads"');
        expect(svg).toContain('data-road-arrangement="current-v"');
        expect(svg).toContain('data-road-bag="canvas-pouch"');
        expect(svg).toContain('data-road-rope="drawstring"');
        expect(svg).toContain('data-road-material="wood"');
        expect(svg.match(/data-road-segment="[1-2]"/g)).toHaveLength(2);
        expect(svg).toContain('transform="rotate(-18 25 42)"');
        expect(svg).toContain('transform="rotate(18 35 42)"');
        expect(svg).toContain('x="21" y="24" width="8" height="22"');
        expect(svg).toContain('x="31" y="24" width="8" height="22"');
        expect(svg).not.toContain('x="3" y="48" width="54" height="14"');
    });
});
