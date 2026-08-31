import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

describe('Marrakech action dock mockup', () => {
    test('keeps tablet and desktop on the two-row three-column dock', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');

        for (const layout of ['tablet', 'desktop']) {
            const html = renderToStaticMarkup(createElement(ActionDockPreview, {
                phase: 'PAYMENT',
                isMyTurn: true,
                direction: null,
                selectionCount: 0,
                latestRoll: 3,
                layout
            }));

            expect(html).toContain('data-dock-row="turn"');
            expect(html).toContain('Ken 的回合');
            expect(html).not.toContain('>当前地毯<');
            expect(html).toContain('transform:rotate(-90deg)');
            expect(html).toContain('transform:rotate(90deg)');
            expect(html).toContain('data-assam-compass="true"');
            expect(html.indexOf('data-dock-row="turn"')).toBeLessThan(html.indexOf('data-dock-row="main"'));
            expect(html.match(/data-dock-column=/g)).toHaveLength(3);
            expect(html.indexOf('data-dock-column="die"')).toBeLessThan(html.indexOf('data-dock-column="text"'));
            expect(html.indexOf('data-dock-column="text"')).toBeLessThan(html.indexOf('data-dock-column="buttons"'));
        }
    });

    test('gives mobile text a full row above the die and buttons', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');
        const html = renderToStaticMarkup(createElement(ActionDockPreview, {
            phase: 'PAYMENT',
            isMyTurn: true,
            direction: null,
            selectionCount: 0,
            latestRoll: 3,
            layout: 'mobile'
        }));

        expect(html.indexOf('data-dock-row="turn"')).toBeLessThan(html.indexOf('data-dock-row="mobile-text"'));
        expect(html.indexOf('data-dock-row="mobile-text"')).toBeLessThan(html.indexOf('data-dock-row="mobile-controls"'));
        expect(html.match(/data-dock-column=/g)).toHaveLength(2);
        expect(html.indexOf('data-dock-column="die"')).toBeLessThan(html.indexOf('data-dock-column="buttons"'));
        expect(html).toContain('你落在 Noor 的地毯上，需要支付 4 枚迪拉姆。');
    });

    test('keeps Assam directions and confirmation in separate rows', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');
        const html = renderToStaticMarkup(createElement(ActionDockPreview, {
            phase: 'TURN_ASSAM',
            isMyTurn: true,
            direction: 'straight',
            selectionCount: 0,
            latestRoll: 3,
            layout: 'mobile'
        }));

        expect(html.match(/data-direction-action/g)).toHaveLength(3);
        expect(html.indexOf('data-action-row="directions"')).toBeLessThan(html.indexOf('data-action-row="confirm"'));
        expect(html).toContain('确认方向');
    });

    test('keeps player, rug, latest die, and phase actions visible when it is not my turn', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');
        const html = renderToStaticMarkup(createElement(ActionDockPreview, {
            phase: 'PAYMENT',
            isMyTurn: false,
            direction: null,
            selectionCount: 0,
            latestRoll: 4,
            layout: 'desktop'
        }));

        expect(html).toContain('Mira');
        expect(html).not.toContain('>当前地毯<');
        expect(html).toContain('最近点数');
        expect(html).toContain('支付 4');
        expect(html).toContain('disabled=""');
    });

    test('lets one selected rug cell be cleared before a second cell is chosen', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');
        const html = renderToStaticMarkup(createElement(ActionDockPreview, {
            phase: 'PLACE_RUG',
            isMyTurn: true,
            direction: null,
            selectionCount: 1,
            latestRoll: 2,
            layout: 'tablet'
        }));

        expect(html).toContain('已选择 1/2 格');
        expect(html).toContain('清除选择');
        expect(html).toContain('确认铺设');
        expect(html).toMatch(/清除选择<\/button>/);
        expect(html).toMatch(/disabled=""[^>]*>确认铺设<\/button>/);
    });

    test('shows game over as terminal information without a no-op action', async () => {
        const { ActionDockPreview } = await import('./ActionDockMockup.jsx');
        const html = renderToStaticMarkup(createElement(ActionDockPreview, {
            phase: 'GAME_OVER',
            isMyTurn: false,
            direction: null,
            selectionCount: 0,
            latestRoll: 4,
            layout: 'desktop'
        }));

        expect(html).toContain('本局已结束');
        expect(html).not.toContain('<button');
    });
});
