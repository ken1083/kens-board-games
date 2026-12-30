import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildFlightKeyframes, ResolutionFlyLayer } from './ResolutionFlyLayer.jsx';

describe('For Sale resolution flyer', () => {
    it('flies directly to the ring for 900ms and fades there for 100ms', () => {
        const frames = buildFlightKeyframes(
            { x: 10, y: 100 },
            { x: 90, y: 20 },
        );

        expect(frames).toEqual([
            {
                transform: 'translate(10px, 100px) translate(-50%, -50%)',
                opacity: 1,
                easing: 'ease-in-out',
            },
            {
                transform: 'translate(90px, 20px) translate(-50%, -50%)',
                opacity: 1,
                offset: 0.9,
                easing: 'linear',
            },
            {
                transform: 'translate(90px, 20px) translate(-50%, -50%)',
                opacity: 0,
            },
        ]);
    });

    it('keeps the width of the card it leaves from', () => {
        const html = renderToStaticMarkup(createElement(ResolutionFlyLayer, {
            flyer: { id: 1, from: { x: 10, y: 100, width: 176 }, to: { x: 90, y: 20 } },
            renderFlyer: () => null,
        }));

        expect(html).toContain('width:176px');
    });
});
