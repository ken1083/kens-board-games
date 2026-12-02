// Existing scenarios, real panels, controlled acknowledgements and Board integration.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const front = '/@fs/' + fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/');
const shared = '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [], results = [];
page.on('pageerror', e => errors.push(e.message));
async function check(scope, condition, action) {
    try { await action(); results.push({ scope, condition, status: 'PASS' }); }
    catch (e) { results.push({ scope, condition, status: 'FAIL', message: e.message }); throw e; }
}
const settle = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const modal = page.locator('dialog.catan-modal-overlay[open], dialog.game-members-dialog[open]').last();
const actions = () => page.evaluate(() => window.fixtureActions);
async function activate(button, key = 'Enter') { await button.focus(); await page.keyboard.press(key); await settle(); }
async function fixture(kind, busy = false) {
    await page.evaluate(args => window.keyboardFixture(...args), [kind, busy]);
    await modal.waitFor(); await settle();
}
async function cycle(scope) {
    const ids = await modal.evaluate(d => {
        const controls = [...d.querySelectorAll('button,[href],input,select,textarea,summary,[tabindex]')]
            .filter(e => e.tabIndex >= 0 && !e.matches(':disabled') && e.getClientRects().length);
        controls.forEach((e, i) => e.dataset.keyboardOrder = String(i));
        d.querySelector('[data-dialog-title]').focus();
        return controls.map(e => e.dataset.keyboardOrder);
    });
    await check(scope, 'Tab: all enabled controls in order and wrap', async () => {
        for (const id of [...ids, ids[0]]) {
            await page.keyboard.press('Tab');
            assert.equal(await page.evaluate(() => document.activeElement.dataset.keyboardOrder), id, await page.evaluate(() => document.activeElement.outerHTML.slice(0, 300)));
        }
    });
    await check(scope, 'Shift+Tab: all enabled controls in reverse and wrap', async () => {
        for (const id of [...ids].reverse().concat(ids.at(-1))) {
            await page.keyboard.press('Shift+Tab');
            assert.equal(await page.evaluate(() => document.activeElement.dataset.keyboardOrder), id);
        }
    });
    await check(scope, 'background inert; title Enter/Space and game shortcuts do nothing', async () => {
        await modal.locator('[data-dialog-title]').focus();
        await page.evaluate(() => document.querySelector('[data-action="trade"]').focus());
        assert.ok(await modal.evaluate(d => d.contains(document.activeElement)));
        const before = await actions();
        for (const key of ['Enter', 'Space', 'r', 'e', '1', '2', '3', 'd', 't']) await page.keyboard.press(key);
        assert.deepEqual(await actions(), before);
        assert.deepEqual(await page.evaluate(() => window.boardActions), []);
    });
}
try {
    await page.goto(base + '/dev/catan/end-game?locale=zh-CN&mode=view&seat=0');
    await page.locator('.catan-endgame-modal').waitFor();
    const end = await page.evaluate(() => window.__dev.getState());
    await page.goto(base + '/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0');
    await page.locator('.catan-canvas').waitFor();
    await page.evaluate(async ({ front, shared, end }) => {
        const { default: React } = await import('/node_modules/.vite/deps/react.js');
        const { default: DOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
        const { default: { flushSync } } = await import('/node_modules/.vite/deps/react-dom.js');
        const mods = await Promise.all(['TradeModal','DiscardModal','StealPicker','ResourcePickerModal','EndGameStats','KeyBindingsContent']
            .map(n => import(front + 'components/hud/' + n + '.jsx')));
        const { RoomPanel } = await import('/src/components/game/RoomPanel.jsx');
        const { socket } = await import('/src/core/services/socket.js');
        const { CLIENT_EVENTS, SERVER_EVENTS } = await import(shared + 'events.js');
        const emit = socket.emit.bind(socket);
        window.boardActions = [];
        socket.emit = (event, ...args) => {
            if (event === CLIENT_EVENTS.GAME_ACTION) { window.boardActions.push(args[0]); return socket; }
            return emit(event, ...args);
        };
        // Commit each injected snapshot before the next synthetic key tests it.
        window.injectKeyboardState = state => flushSync(() => window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state));
        window.injectKeyboardError = (code = 'INVALID_TRADE') => window.__dev.inject(SERVER_EVENTS.GAME_ERROR, code);
        window.baseKeyboardState = structuredClone(window.__dev.getState());
        const host = document.createElement('div'); document.body.append(host);
        const root = DOM.createRoot(host);
        function trigger() {
            let button = document.getElementById('keyboard-fixture-trigger');
            if (!button) { button = document.createElement('button'); button.id = 'keyboard-fixture-trigger'; button.textContent = 'Test trigger'; document.body.append(button); }
            button.hidden = false; button.disabled = false; return button;
        }
        const players = ['red','blue','orange','green'].map((color,i) => ({
            id: 'p'+i, color, name: 'W'.repeat(15), resources: { WOOD:8, BRICK:2, SHEEP:4, WHEAT:4, ORE:4 },
        }));
        const stock = { WOOD:1, BRICK:0, SHEEP:2, WHEAT:4, ORE:0 };
        window.fixtureActions = [];
        window.keyboardFixture = (kind, busy = false) => {
            trigger().focus(); window.fixtureActions = []; window.boardActions = []; window.fixtureClosed = 0;
            const gameState = { phase:'MAIN_PHASE', currentPlayerIndex:0, players:structuredClone(players), bank:stock,
                bankRates:{ p0:{ WOOD:4, BRICK:4, SHEEP:4, WHEAT:4, ORE:4 } } };
            const onClose = () => { window.fixtureClosed++; root.render(null); };
            const sendAction = (type,payload) => window.fixtureActions.push({type,payload});
            let Component = mods[0].default, props = {gameState,currentPlayerId:'p0',onClose,sendAction,busy};
            if (kind.startsWith('trade-own') || kind.startsWith('trade-recipient')) {
                const status = kind.split(':')[1] || '';
                gameState.pendingTrade = {proposerId:'p0',give:{WOOD:1},want:{ORE:1},responses:status?{p1:status}:{}};
                if (kind.startsWith('trade-recipient')) props.currentPlayerId='p1';
            } else if (kind==='discard') { Component=mods[1].default; gameState.pendingDiscards={p0:5}; }
            else if (kind==='steal') { Component=mods[2].default; gameState.phase='MOVE_ROBBER'; gameState.pendingSteal={candidates:['p1','p2']}; }
            else if (kind.startsWith('plenty') || ['monopoly','gold','empty-bank'].includes(kind)) {
                Component=mods[3].default;
                const mono=kind==='monopoly', gold=kind==='gold';
                props={ title:mono?'垄断 (Monopoly)':gold?'金矿产出 (Gold)':'丰收 (Year of Plenty)',
                    sub:'选择资源',count:mono||gold||kind==='plenty-one'?1:kind==='empty-bank'?0:2,
                    stock:mono?undefined:stock,busy,onCancel:onClose,cancelLabel:gold?'暂时关闭':'取消',
                    onPick:picks=>sendAction(gold?'PICK_GOLD_RESOURCE':'PLAY_DEV_CARD',
                        gold?{resource:picks[0]}:mono?{cardType:'MONOPOLY',resource:picks[0]}:{cardType:'YEAR_OF_PLENTY',resources:picks}) };
            } else if (kind==='end-game') { Component=mods[4].default; props={gameState:end,onClose}; }
            else if (kind==='help') { Component=RoomPanel; props={onClose, initialTab:'keys', keyBindings:React.createElement(mods[5].default)}; }
            root.render(React.createElement(Component,{...props,key:kind}));
        };
        window.clearKeyboardFixture=()=>root.render(null);
        const nestedHost = document.createElement('div'); document.body.append(nestedHost);
        const nested = DOM.createRoot(nestedHost);
        window.openNestedKeyboardHelp = () => nested.render(React.createElement(RoomPanel, { initialTab:'keys', keyBindings:React.createElement(mods[5].default), onClose: () => nested.render(null) }));
    }, {front,shared,end});
    // The developer toolbar is not game UI and can cover the first phone action.
    await page.locator('summary[aria-label^="展开或收起开发场景控制"]').evaluate(el => { el.parentElement.style.display = 'none'; });
    const cases=['trade-compose','trade-bank','trade-own','trade-own:accept',
        'trade-recipient','trade-recipient:accept','trade-recipient:reject','trade-recipient:reconsider',
        'discard','steal','monopoly','plenty-two','plenty-one','gold','empty-bank','end-game','help'];
    if (process.env.CATAN_FEEDBACK_ONLY) {
        const setState = async changes => {
            await page.evaluate(changes => {
                const state = structuredClone(window.baseKeyboardState);
                Object.assign(state, changes);
                window.feedbackState = state;
                window.injectKeyboardState(state);
                window.boardActions = [];
            }, changes);
            await settle();
        };
        for (const [width, height] of [[320,568],[568,320],[1280,900]]) {
            await page.setViewportSize({ width, height });
            await setState({ currentPlayerIndex: 1 });
            for (const action of ['road','settlement','city','dev','trade']) await check('disabled '+action, width+'x'+height+' explains without sending an action', async () => {
                const button = page.locator(`[data-action="${action}"]`);
                await button.scrollIntoViewIfNeeded();
                assert.equal(await button.getAttribute('aria-disabled'), 'true');
                assert.equal(await button.evaluate(el => el.disabled), false);
                await button.click({ force: true });
                const hint = page.locator('.catan-action-hint:popover-open');
                await settle();
                assert.ok(await hint.isVisible(), await button.evaluate(el => JSON.stringify({button:el.outerHTML.slice(0,360), focus:document.activeElement.outerHTML.slice(0,200), hints:[...document.querySelectorAll('.catan-action-hint')].map(h=>({open:h.matches(':popover-open'),text:h.textContent})), hit:document.elementFromPoint(el.getBoundingClientRect().x+8,el.getBoundingClientRect().y+8)?.outerHTML.slice(0,180)})));
                assert.match(await hint.textContent(), /不是你的回合/);
                assert.ok(await hint.evaluate(el => {
                    const r = el.getBoundingClientRect();
                    return r.left >= 7 && r.right <= innerWidth - 7 && r.top >= 7 && r.bottom <= innerHeight - 7;
                }));
                await page.keyboard.press('e');
                assert.deepEqual(await page.evaluate(() => window.boardActions), []);
                await button.click({ force: true });
                await hint.waitFor({ state: 'hidden' });
                await page.locator('.catan-player-name').first().focus();
                await button.focus(); await hint.waitFor();
                await page.keyboard.press('Enter');
                assert.deepEqual(await page.evaluate(() => window.boardActions), []);
                await page.keyboard.press('Escape');
                await hint.waitFor({ state: 'hidden' });
                await button.evaluate(el => el.blur());
            });
        }
        const me = await page.evaluate(() => window.baseKeyboardState.players[0].id);
        await page.setViewportSize({ width: 320, height: 568 });
        for (const kind of ['discard','steal','trade','gold','bank']) await check('panel error '+kind, 'rejection remains in its panel after toast expiry and unrelated updates; retry is available', async () => {
            await setState({ pendingDiscards: undefined, pendingSteal: undefined, pendingGoldChoices: undefined, pendingTrade: undefined });
            await setState(kind === 'discard' ? { phase:'WAIT_DISCARD', pendingDiscards:{[me]:5} }
                : kind === 'steal' ? { phase:'MOVE_ROBBER', pendingSteal:{candidates:[await page.evaluate(() => window.baseKeyboardState.players[1].id)]} }
                    : kind === 'gold' ? { pendingGoldChoices:{[me]:2} } : {});
            if (kind === 'trade' || kind === 'bank') await page.locator('[data-action="trade"]').click();
            await modal.waitFor();
            let submit;
            if (kind === 'discard') {
                const cards = modal.getByRole('button',{name:/^添加.+到选择弃牌$/});
                for(let i=0;i<5;i++) await cards.nth(await cards.evaluateAll(bs=>bs.findIndex(b=>!b.disabled))).click();
                submit = modal.getByRole('button',{name:'弃牌',exact:true});
            } else if (kind === 'steal') submit = modal.locator('.catan-steal-target').first();
            else if (kind === 'gold') submit = modal.getByRole('button',{name:'小麦',exact:true});
            else if (kind === 'trade') {
                await modal.getByRole('button',{name:'添加木材到你出',exact:true}).click();
                await modal.getByRole('button',{name:'添加矿石到你要',exact:true}).click();
                submit = modal.getByRole('button',{name:'发送方案',exact:true});
            } else {
                await modal.getByRole('button',{name:'银行/港口',exact:true}).click();
                const give = modal.getByRole('button',{name:/^选择.+作为出牌资源$/});
                await give.nth(await give.evaluateAll(bs=>bs.findIndex(b=>!b.disabled))).click();
                await modal.getByRole('button',{name:'添加矿石到要换的资源',exact:true}).click();
                submit = modal.getByRole('button',{name:'交换',exact:true});
            }
            await submit.click(); await settle();
            assert.equal(await page.evaluate(()=>window.boardActions.length),1);
            await page.evaluate(()=>{
                window.injectKeyboardError('INSUFFICIENT_RESOURCES');
                const state = structuredClone(window.feedbackState);
                state.players[1].score++;
                window.injectKeyboardState(state);
            }); await settle();
            const alert = modal.getByRole('alert'); await alert.waitFor();
            assert.match(await alert.textContent(),/资源不足/);
            await page.waitForTimeout(4200);
            assert.ok(await alert.isVisible());
            await page.evaluate(()=>{
                const state = structuredClone(window.feedbackState);
                state.players[1].score++;
                window.injectKeyboardState(state);
            }); await settle();
            assert.ok(await alert.isVisible());
            assert.ok(await modal.getByRole('button',{name:/关闭|取消/}).first().isEnabled());
            if (kind === 'bank') assert.match(await alert.textContent(),/当前手牌/);
            else {
                await submit.click(); await settle();
                assert.equal(await page.evaluate(()=>window.boardActions.length),2);
                assert.equal(await modal.getByRole('alert').count(),0);
                await page.evaluate(()=>window.injectKeyboardError('INSUFFICIENT_RESOURCES')); await settle();
            }
            await page.keyboard.press('Escape'); await modal.waitFor({state:'hidden'});
        });
        await check('bank batch rejection', 'same-task error and partial success release busy state without resending successful exchanges', async () => {
            const players = await page.evaluate(() => structuredClone(window.baseKeyboardState.players));
            players[0].resources = { WOOD:8, BRICK:0, SHEEP:0, WHEAT:0, ORE:0 };
            await setState({ players, phase:'MAIN_PHASE', currentPlayerIndex:0,
                settings:{ ...await page.evaluate(() => window.baseKeyboardState.settings), hiddenBank:'fully-hidden' },
                bank:{ WOOD:{available:true}, BRICK:{available:true}, SHEEP:{available:true}, WHEAT:{available:true}, ORE:{available:true} },
                bankRates:{[me]:{WOOD:4,BRICK:4,SHEEP:4,WHEAT:4,ORE:4}},
                pendingDiscards:undefined, pendingSteal:undefined, pendingGoldChoices:undefined, pendingTrade:undefined });
            await page.locator('[data-action="trade"]').click();
            await modal.getByRole('button',{name:'银行/港口',exact:true}).click();
            await modal.getByRole('button',{name:'选择木材作为出牌资源',exact:true}).click();
            await modal.getByRole('button',{name:'添加羊毛到要换的资源',exact:true}).click();
            await modal.getByRole('button',{name:'添加矿石到要换的资源',exact:true}).click();
            await modal.getByRole('button',{name:'交换',exact:true}).click();
            await settle();
            assert.equal(await page.evaluate(()=>window.boardActions.length),2);
            await page.evaluate(()=>{
                window.injectKeyboardError('INSUFFICIENT_RESOURCES');
                const state=structuredClone(window.feedbackState);
                state.players[0].resources={WOOD:4,BRICK:0,SHEEP:0,WHEAT:0,ORE:1};
                window.injectKeyboardState(state);
            });
            await settle();
            assert.match(await modal.getByRole('alert').textContent(),/当前手牌/);
            assert.notEqual(await modal.getAttribute('aria-busy'),'true');
            assert.equal(await page.evaluate(()=>window.boardActions.length),2);
            await page.keyboard.press('Escape');
            await modal.waitFor({state:'hidden'});
        });
        assert.deepEqual(errors, []);
        console.log('Catan feedback: '+results.length+' conditions passed.');
    } else if (process.env.CATAN_PANEL_REFLOW_ONLY) {
        const cdp = await page.context().newCDPSession(page);
        const variants = [...cases, 'trade-dragged', 'discard-busy', 'gold-busy'];
        for (const variant of variants) {
            await cdp.send('Emulation.clearDeviceMetricsOverride');
            await page.setViewportSize({ width: 1440, height: 900 });
            const kind = variant === 'trade-dragged' ? 'trade-compose' : variant.replace('-busy', '');
            await fixture(kind, variant.endsWith('-busy'));
            if (kind === 'trade-bank') {
                await activate(modal.getByRole('button', { name: '银行/港口', exact: true }));
                await activate(modal.getByRole('button', { name: '选择小麦作为出牌资源', exact: true }));
                await activate(modal.getByRole('button', { name: '添加羊毛到要换的资源', exact: true }));
            } else if (kind === 'trade-compose') {
                await activate(modal.getByRole('button', { name: '添加木材到你出', exact: true }));
                await activate(modal.getByRole('button', { name: '添加木材到你出', exact: true }));
                await activate(modal.getByRole('button', { name: '添加矿石到你要', exact: true }));
            } else if (kind === 'discard' && !variant.endsWith('-busy')) {
                await activate(modal.getByRole('button', { name: '添加木材到选择弃牌', exact: true }));
                await activate(modal.getByRole('button', { name: '添加木材到选择弃牌', exact: true }));
            } else if (kind === 'plenty-two') {
                await activate(modal.getByRole('button', { name: '木材', exact: true }));
            } else if (kind === 'end-game') {
                await activate(modal.getByRole('button', { name: '经济', exact: true }));
            }
            if (variant === 'trade-dragged') {
                const h = await modal.locator('[data-dialog-title]').boundingBox();
                await page.mouse.move(h.x + 15, h.y + 10); await page.mouse.down();
                await page.mouse.move(h.x + 160, h.y + 80, { steps: 4 }); await page.mouse.up();
            }
            const snapshot = () => modal.evaluate(d => ({
                selected: [...d.querySelectorAll('.catan-trade-selected-card')].map(e => [e.getAttribute('aria-label'), e.textContent]),
                disabled: [...d.querySelectorAll('button')].map(e => [e.getAttribute('aria-label') || e.textContent, e.matches(':disabled')]),
                tables: d.querySelectorAll('.catan-endgame-table-frame').length,
                busy: d.getAttribute('aria-busy'),
            }));
            const before = await snapshot();
            await modal.evaluate(d => {
                const focus = d.querySelector('.game-members-body, .catan-trade-selected-card, .catan-trade-player-name, .catan-steal-target, [data-dialog-title]');
                focus.focus(); window.reflowFocus = focus;
                const scroller = d.querySelector('.game-members-body') || d.firstElementChild;
                scroller.scrollTop = Math.min(100, scroller.scrollHeight - scroller.clientHeight);
            });
            for (const [label, width, height, scale, textScale] of [
                ['portrait', 320, 568, 1, 1], ['rotate to landscape', 568, 320, 1, 1],
                ['rotate back', 320, 568, 1, 1], ['tablet', 768, 1024, 1, 1],
                ['desktop', 1440, 900, 1, 1], ['200% page zoom emulation', 720, 450, 2, 1],
                ['zoom reset', 1440, 900, 1, 1], ['200% text desktop', 1440, 900, 1, 2],
                ['200% text portrait', 320, 568, 1, 2], ['text reset', 320, 568, 1, 1],
            ]) {
                await check(variant, label + ': selections, focus, bounds and reachable controls', async () => {
                    const oldScroll = await modal.evaluate(d => {
                        const e = d.querySelector('.game-members-body') || d.firstElementChild;
                        return e.scrollTop;
                    });
                    await page.setViewportSize({ width, height });
                    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
                    await modal.evaluate((d, scale) => {
                        if (!window.reflowFonts) window.reflowFonts = [...d.querySelectorAll('*')].filter(e => e instanceof HTMLElement)
                            .map(e => [e, e.style.fontSize, parseFloat(getComputedStyle(e).fontSize)]);
                        for (const [e, inline, px] of window.reflowFonts) e.style.fontSize = scale === 1 ? inline : px * scale + 'px';
                    }, textScale);
                    await settle();
                    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), [width, height, scale]);
                    assert.deepEqual(await snapshot(), before, 'local selections/tab/busy state survive reflow');
                    assert.ok(await modal.evaluate(d => d.contains(document.activeElement) && document.activeElement === window.reflowFocus), 'focus stays on the same control');
                    assert.ok(await modal.locator(':scope > :first-child').evaluate(el => {
                        const r = el.getBoundingClientRect();
                        return r.left >= 7 && r.right <= innerWidth - 7 && r.top >= 7 && r.bottom <= innerHeight - 7 && el.scrollWidth <= el.clientWidth + 1;
                    }), 'panel fits without horizontal overflow');
                    if (oldScroll > 0) assert.ok(await modal.evaluate(d => {
                        const e = d.querySelector('.game-members-body') || d.firstElementChild;
                        return e.scrollHeight <= e.clientHeight + 1 || e.scrollTop > 0;
                    }), 'scroll does not jump to the top while content still overflows');
                    assert.deepEqual(await actions(), []);
                    const unreachable = await modal.evaluate(d => {
                        const scroll = [...d.querySelectorAll('*')].filter(e => e instanceof HTMLElement && (e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth))
                            .map(e => [e, e.scrollTop, e.scrollLeft]);
                        const failed = [];
                        for (const button of d.querySelectorAll('button:enabled')) {
                            button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
                            const r = button.getBoundingClientRect();
                            if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1)
                                failed.push(button.getAttribute('aria-label') || button.textContent);
                        }
                        for (const [e, top, left] of scroll) { e.scrollTop = top; e.scrollLeft = left; }
                        return failed;
                    });
                    assert.deepEqual(unreachable, [], 'enabled controls remain reachable at this size/scale');
                    if (textScale === 2 && width === 320 && ['trade-compose', 'discard', 'plenty-two', 'end-game', 'help'].includes(kind))
                        await page.screenshot({ path: join(tmpdir(), 'catan-reflow-text-' + variant + '.png') });
                });
            }
            await check(variant, 'all enabled controls remain reachable after reflow', async () => {
                const buttons = modal.locator('button:enabled');
                for (const button of await buttons.all()) {
                    await button.evaluate(el => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
                    await settle();
                    assert.ok(await button.evaluate(el => {
                        const r = el.getBoundingClientRect();
                        return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1;
                    }), await button.getAttribute('aria-label') || await button.textContent());
                }
            });
            await page.evaluate(() => { window.reflowFonts = null; window.clearKeyboardFixture(); });
            await settle();
        }
        assert.deepEqual(errors, []);
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        await page.setViewportSize({ width: 320, height: 568 });
        await page.locator('[data-action="trade"]').click();
        await modal.waitFor();
        await activate(modal.getByRole('button', { name: '添加木材到你出', exact: true }));
        await activate(modal.getByRole('button', { name: '添加木材到你出', exact: true }));
        await activate(modal.getByRole('button', { name: '添加矿石到你要', exact: true }));
        for (const [width, height] of [[568,320],[320,568],[768,1024],[1440,900],[720,450],[320,568]]) {
            await check('actual Board trade', width + 'x' + height + ': draft survives layout changes', async () => {
                await page.setViewportSize({ width, height }); await settle();
                assert.equal(await modal.getByRole('button', { name: '从你出移除木材', exact: true }).count(), 1);
                assert.equal(await modal.getByRole('button', { name: '从你要移除矿石', exact: true }).count(), 1);
                assert.ok(await modal.getByRole('button', { name: '发送方案', exact: true }).isEnabled());
                assert.deepEqual(await page.evaluate(() => window.boardActions), []);
            });
        }
        await check('actual Board trade', 'submit preserves exact WOOD×2 / ORE×1 payload after rotation', async () => {
            await activate(modal.getByRole('button', { name: '发送方案', exact: true }));
            assert.deepEqual((await page.evaluate(() => window.boardActions)).map(a => ({ type: a.type, payload: a.payload })),
                [{ type: 'PROPOSE_TRADE', payload: { give: { WOOD: 2 }, want: { ORE: 1 } } }]);
        });
        console.log('Catan panel reflow: ' + results.length + ' conditions passed.');
    } else {
    for (const [width,height] of process.env.CATAN_KEYBOARD_ACTIONS_ONLY ? [] : [[320,568],[568,320],[1280,900]]) {
        await page.setViewportSize({width,height});
        for (const kind of cases) {
            const scope=kind+' '+width+'x'+height;
            await fixture(kind);
            if (kind==='trade-bank') await activate(modal.getByRole('button',{name:'银行/港口',exact:true}));
            await check(scope,'native modal, initial title focus, viewport bounds',async()=>{
                assert.ok(await modal.evaluate(d=>d instanceof HTMLDialogElement&&d.getAttribute('aria-modal')==='true'));
                if (kind!=='trade-bank') assert.ok(await modal.evaluate(d=>d.querySelector('[data-dialog-title]')===document.activeElement));
                const b=await modal.locator(':scope > :first-child').boundingBox();
                assert.ok(b.x>=7&&b.y>=7&&b.x+b.width<=width-7&&b.y+b.height<=height-7);
            });
            await cycle(scope);
            if (kind.includes('trade-own')||kind.includes('trade-recipient')||kind==='end-game') {
                await check(scope,'name Enter/Space do nothing; ArrowRight scrolls',async()=>{
                    const name=modal.locator('.catan-trade-player-name,.catan-endgame-player-name').first();
                    await name.focus();
                    for (const key of ['Enter','Space']) await page.keyboard.press(key);
                    assert.deepEqual(await actions(),[]);
                    await name.evaluate(e=>e.scrollLeft=0); await page.keyboard.press('ArrowRight');
                    await page.waitForTimeout(180);
                    const before = await name.evaluate(e => e.scrollLeft);
                    assert.ok(await name.evaluate(e=>e.scrollWidth<=e.clientWidth||e.scrollLeft>0));
                    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(180);
                    assert.ok(await name.evaluate((e, before) => before === 0 || e.scrollLeft < before, before));
                });
            }
            await check(scope,'Escape hides/cancels once without action and returns focus',async()=>{
                await page.keyboard.press('Escape'); await modal.waitFor({state:'hidden'});
                await page.waitForFunction(selector => document.activeElement?.matches(selector),
                    kind === 'end-game' ? '.catan-end-turn' : '#keyboard-fixture-trigger');
                assert.equal(await page.evaluate(()=>window.fixtureClosed),1); assert.deepEqual(await actions(),[]);
            });
        }
        await fixture('help');
        await page.screenshot({path:join(tmpdir(),'catan-keybindings-'+width+'x'+height+'.png')});
        await page.keyboard.press('Escape');
    }
    for (const key of ['Enter','Space']) {
        for (const kind of ['trade-compose','trade-bank','discard','steal','monopoly','plenty-two','plenty-one','gold']) {
            await fixture(kind);
            await check(kind+' '+key,'focused controls add/remove/submit exact action; disabled choices inert',async()=>{
                if (kind==='trade-compose'||kind==='discard') {
                    const context=kind==='discard'?'选择弃牌':'你出';
                    const add=modal.getByRole('button',{name:'添加木材到'+context});
                    await activate(add,key);
                    await activate(modal.getByRole('button',{name:'从'+context+'移除木材'}),key);
                    assert.deepEqual(await actions(),[]);
                    if (kind==='discard') {
                        assert.ok(await modal.getByRole('button',{name:'弃牌',exact:true}).isDisabled());
                        for(let i=0;i<5;i++) await activate(add,key);
                        await activate(modal.getByRole('button',{name:'弃牌',exact:true}),key);
                        assert.equal((await actions())[0].payload.discards.WOOD,5);
                    } else {
                        await activate(add,key); await activate(modal.getByRole('button',{name:'添加矿石到你要'}),key);
                        await activate(modal.getByRole('button',{name:'发送方案'}),key);
                        assert.deepEqual(await actions(),[{type:'PROPOSE_TRADE',payload:{give:{WOOD:1},want:{ORE:1}}}]);
                    }
                } else if (kind==='trade-bank') {
                    await activate(modal.getByRole('button',{name:'银行/港口',exact:true}),key);
                    await activate(modal.getByRole('button',{name:'选择木材作为出牌资源'}),key);
                    await activate(modal.getByRole('button',{name:'添加羊毛到要换的资源'}),key);
                    await activate(modal.getByRole('button',{name:/交换/}),key);
                    assert.deepEqual(await actions(),[{type:'TRADE_WITH_BANK',payload:{give:'WOOD',want:'SHEEP'}}]);
                } else if (kind==='steal') {
                    await activate(modal.locator('.catan-steal-target').first(),key);
                    assert.deepEqual(await actions(),[{type:'STEAL_FROM',payload:{targetId:'p1'}}]);
                } else {
                    const wood=modal.getByRole('button',{name:'木材',exact:true}); await activate(wood,key);
                    if (kind==='plenty-two') {
                        assert.deepEqual(await actions(),[]); assert.ok(await wood.isDisabled());
                        await activate(modal.getByRole('button',{name:'从丰收移除木材'}),key);
                        assert.ok(await wood.isEnabled()); await activate(wood,key);
                        await activate(modal.getByRole('button',{name:'小麦',exact:true}),key);
                    }
                    assert.equal((await actions()).length,1);
                    assert.equal((await actions())[0].type,kind==='gold'?'PICK_GOLD_RESOURCE':'PLAY_DEV_CARD');
                }
            });
            await page.keyboard.press('Escape');
        }
        for (const [kind,label,type,payload] of [
            ['trade-own','撤销方案','CANCEL_TRADE',undefined], ['trade-own:accept','成交','CONFIRM_TRADE',{partnerId:'p1'}],
            ['trade-recipient','接受','RESPOND_TRADE',{response:'accept'}], ['trade-recipient','拒绝','RESPOND_TRADE',{response:'reject'}],
            ['trade-recipient:accept','我再想想','RESPOND_TRADE',{response:'reconsider'}],
        ]) {
            await fixture(kind); await check(kind+' '+key,label+' sends exact action',async()=>{
                await activate(modal.getByRole('button',{name:label,exact:true}).first(),key);
                assert.deepEqual(await actions(),[{type,payload}]);
            }); await page.keyboard.press('Escape');
        }
    }
    for (const kind of ['gold', 'plenty-one']) for (const key of ['Enter', 'Space']) {
        await fixture(kind);
        await check(kind + ' held ' + key, 'held selection key sends one action', async () => {
            await modal.getByRole('button', { name: '木材', exact: true }).focus();
            await page.keyboard.down(key); await page.keyboard.down(key); await page.keyboard.up(key);
            assert.equal((await actions()).length, 1);
        });
        await page.keyboard.press('Escape');
    }
    for (const kind of ['trade-compose','trade-bank','trade-own','trade-recipient','discard','steal','monopoly','plenty-two','gold']) {
        await fixture(kind,true);
        await check(kind,'busy Escape/close blocked, Tab contained, no duplicate action',async()=>{
            assert.ok(await modal.getByRole('button',{name:/关闭|取消/}).first().isDisabled());
            await page.keyboard.press('Escape'); assert.ok(await modal.isVisible());
            for(const key of ['Tab','Shift+Tab','Enter','Space']) await page.keyboard.press(key);
            assert.ok(await modal.evaluate(d=>d.contains(document.activeElement)));
            assert.deepEqual(await actions(),[]); assert.equal(await page.evaluate(()=>window.fixtureClosed),0);
        });
        await page.evaluate(()=>window.clearKeyboardFixture()); await settle();
    }
    for(const kind of ['plenty-two','discard']) {
        await fixture(kind);
        await activate(modal.getByRole('button',{name:kind==='discard'?'添加木材到选择弃牌':'木材',exact:true}));
        await page.keyboard.press('Escape'); await fixture(kind);
        await check(kind,'closing clears local selection on reopen',async()=>{
            if(kind==='discard') assert.ok(await modal.getByRole('button',{name:'弃牌',exact:true}).isDisabled());
            else assert.equal(await modal.locator('.catan-trade-selected').count(),0);
        }); await page.keyboard.press('Escape');
    }
    for(const condition of ['removed','disabled','hidden']) {
        await fixture('discard');
        await page.evaluate(condition=>{
            const t=document.getElementById('keyboard-fixture-trigger');
            if(condition==='removed') t.remove(); else if(condition==='disabled') t.disabled=true; else t.hidden=true;
        },condition);
        await page.keyboard.press('Escape');
        await check('focus restoration',condition+' trigger falls back to available reopen button',async()=>{
            await page.waitForFunction(()=>document.activeElement?.matches('.catan-end-turn'));
        });
    }
    for (const key of ['Enter', 'Space']) for (const kind of cases) {
        await fixture(kind);
        await check(kind + ' ' + key, 'close/cancel button closes once without action', async () => {
            await activate(modal.getByRole('button', { name: /关闭|取消|Close/ }).first(), key);
            await modal.waitFor({ state: 'hidden' });
            assert.equal(await page.evaluate(() => window.fixtureClosed), 1);
            assert.deepEqual(await actions(), []);
        });
    }
    for (const key of ['Enter', 'Space']) {
        await fixture('end-game');
        for (const label of ['总览', '经济', '冲突']) await check('end-game ' + key, label + ' tab switches without action', async () => {
            await activate(modal.getByRole('button', { name: label, exact: true }), key);
            assert.equal(await modal.locator('.catan-endgame-table-frame').count(), label === '经济' ? 3 : 2);
            assert.deepEqual(await actions(), []);
            for (const table of await modal.locator('.catan-endgame-table-scroll').all()) {
                await table.focus(); await table.evaluate(el => el.scrollLeft = 0);
                await page.keyboard.press('ArrowRight'); await page.waitForTimeout(180);
                const before = await table.evaluate(el => el.scrollLeft);
                assert.ok(await table.evaluate(el => el.scrollWidth <= el.clientWidth || el.scrollLeft > 0));
                await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(180);
                assert.ok(await table.evaluate((el, before) => before === 0 || el.scrollLeft < before, before));
                for (const actionKey of ['Enter', 'Space']) await page.keyboard.press(actionKey);
                assert.deepEqual(await actions(), []);
            }
        });
        await page.keyboard.press('Escape');
    }
    await fixture('steal');
    await modal.locator('[data-dialog-title]').focus();
    await page.evaluate(() => window.openNestedKeyboardHelp()); await settle();
    await check('modal stacking', 'Escape closes only the topmost panel and preserves underlying task', async () => {
        assert.equal(await page.locator('dialog[open]').count(), 2);
        await page.keyboard.press('Escape'); await settle();
        assert.equal(await page.locator('dialog[open]').count(), 1);
        assert.equal(await page.evaluate(() => window.fixtureClosed), 0);
        assert.ok(await page.locator('.catan-steal-modal').evaluate(el => el.contains(document.activeElement)));
        await page.keyboard.press('Escape'); await settle();
        assert.equal(await page.locator('dialog[open]').count(), 0);
    });
    async function boardState(changes={}) {
        await page.evaluate(changes=>{
            const state=structuredClone(window.baseKeyboardState); Object.assign(state,changes);
            window.injectKeyboardState(state); window.boardActions=[];
        },changes); await settle();
        if (changes.phase === 'TURN_START' && !changes.currentPlayerIndex && !changes.diceRoll) {
            await page.locator('button[title="点击掷骰"]').waitFor();
        }
    }
    async function boardKey(scope,changes,key,expected) {
        await boardState(changes); await check(scope,key+' phase legality',async()=>{
            await page.keyboard.press(key);
            assert.deepEqual((await page.evaluate(()=>window.boardActions)).map(a=>a.type),expected,
                await page.evaluate(() => JSON.stringify({ active: document.activeElement.outerHTML.slice(0, 250), dialogs: [...document.querySelectorAll('dialog[open],[popover]:popover-open')].map(el => el.outerHTML.slice(0, 100)), turn: document.querySelector('.catan-end-turn')?.outerHTML, dice: document.querySelector('.catan-dice-control')?.outerHTML })));
        });
    }
    await boardKey('MAIN_PHASE own',{},'e',['END_TURN']); await boardKey('MAIN_PHASE own',{},'r',[]);
    await boardKey('TURN_START own',{phase:'TURN_START'},'r',['ROLL_DICE']); await boardKey('TURN_START own',{phase:'TURN_START'},'e',[]);
    for(const phase of ['MAIN_PHASE','TURN_START']) for(const key of ['r','e']) await boardKey(phase+' other',{phase,currentPlayerIndex:1},key,[]);
    for(const phase of ['WAIT_DISCARD','MOVE_ROBBER','ROAD_BUILDING']) for(const key of ['r','e']) await boardKey(phase,{phase},key,[]);
    await boardKey('MAIN_PHASE uppercase', {}, 'Shift+e', ['END_TURN']);
    await boardKey('TURN_START uppercase', { phase: 'TURN_START' }, 'Shift+r', ['ROLL_DICE']);
    const dice = await page.evaluate(() => window.baseKeyboardState.diceRoll);
    await boardState({ phase: 'TURN_START', diceRoll: { ...dice, seq: (dice.seq || 0) + 1 } });
    await check('dice animation', 'R blocked during animation then allowed after it settles', async () => {
        await page.locator('button[title="掷骰中…"]').waitFor();
        await page.keyboard.press('r'); assert.deepEqual(await page.evaluate(() => window.boardActions), []);
        await page.locator('button[title="点击掷骰"]').waitFor(); await page.keyboard.press('r');
        assert.equal((await page.evaluate(() => window.boardActions)).length, 1);
    });
    for (const key of ['e', 'Enter', 'Space']) {
        await boardState();
        await page.locator('.catan-end-turn').focus();
        await check('held key', key + ' sends exactly one End turn', async () => {
            await page.keyboard.down(key); await page.keyboard.down(key); await page.keyboard.up(key);
            assert.deepEqual((await page.evaluate(() => window.boardActions)).map(action => action.type), ['END_TURN']);
        });
    }
    const ids=await page.evaluate(()=>window.baseKeyboardState.players.map(p=>p.id));
    for(const [who,id] of [['self',ids[0]],['other',ids[1]]]) {
        await boardState({pendingGoldChoices:{[id]:2}});
        if(who==='self') await page.keyboard.press('Escape');
        for(const key of ['r','e','1','2','3','d','t']) await check('gold '+who,key+' cannot bypass pending gold',async()=>{
            await page.keyboard.press(key); assert.deepEqual(await page.evaluate(()=>window.boardActions),[]);
        });
        if(who==='other') assert.ok(await page.locator('.catan-end-turn').isDisabled());
    }
    for (const phase of ['MAIN_PHASE', 'TURN_START']) {
    await boardState({ phase });
    await check('input guards ' + phase,'input/textarea/select/editable descendant ignore game shortcuts',async()=>{
        for(const html of ['<input>','<textarea></textarea>','<select><option>r</option></select>','<div contenteditable="true"><span tabindex="0">text</span></div>']) {
            await page.evaluate(html=>{
                const h=document.createElement('div'); h.id='keyboard-input'; h.innerHTML=html; document.body.append(h);
                h.querySelector('input,textarea,select,span').focus();
            },html);
            for(const key of ['r','e','1','2','3','d','t']) await page.keyboard.press(key);
            assert.deepEqual(await page.evaluate(()=>window.boardActions),[]);
            await page.evaluate(()=>document.getElementById('keyboard-input').remove());
        }
    });
    await check('input guards ' + phase,'modifiers/repeat/IME/229/handled events ignore game shortcuts',async()=>{
        await page.evaluate(()=>{
            document.activeElement.blur();
            for(const key of ['r','e','1','2','3','d','t']) for(const flags of [{ctrlKey:true},{altKey:true},{metaKey:true},{repeat:true},{isComposing:true},{keyCode:229}])
                document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,...flags}));
            const e=new KeyboardEvent('keydown',{key:'e',bubbles:true,cancelable:true}); e.preventDefault(); document.dispatchEvent(e);
        }); assert.deepEqual(await page.evaluate(()=>window.boardActions),[]);
    });
    }
    for(const [width,height] of [[320,568],[568,320],[1280,900]]) {
        await page.setViewportSize({width,height}); await boardState();
        const more=page.locator('button[aria-label="更多操作"]:visible');
        await check('More '+width,'shared desktop/phone menu, help, Escape and focus return',async()=>{
            assert.equal(await more.count(),1); await activate(more);
            const menu=page.locator('#game-more-menu'); await menu.waitFor({state:'visible'});
            for(const name of ['快捷键','回到大厅']) assert.equal(await menu.getByRole('button',{name,exact:true}).count(),1);
            for(const name of ['重开一局','终止游戏']) assert.equal(await menu.getByRole('button',{name,exact:true}).count(),1,'seat 0 is the virtual room host');
            for (const key of ['r', 'e', '1', '2', '3', 'd', 't']) await page.keyboard.press(key);
            assert.deepEqual(await page.evaluate(()=>window.boardActions),[]);
            await activate(menu.getByRole('button',{name:'快捷键',exact:true}));
            await page.locator('.game-members-panel').waitFor();
            await page.screenshot({path:join(tmpdir(),'catan-more-help-'+width+'.png')});
            await page.keyboard.press('Escape');
            await page.waitForFunction(()=>document.activeElement?.matches('button[popovertarget="game-more-menu"]'));
            assert.equal(await page.locator('#game-more-menu:popover-open').count(),0);
        });
    }
    await page.goto(base + '/dev/catan/end-game?locale=zh-CN&mode=view&seat=0');
    await page.locator('.catan-endgame-modal').waitFor();
    for (const key of ['Enter', 'Space']) await check('end-game reopen ' + key, 'Escape preserves results; turn button reopens by keyboard', async () => {
        await page.keyboard.press('Escape');
        await modal.waitFor({ state: 'hidden' });
        await activate(page.locator('.catan-end-turn'), key);
        await page.locator('.catan-endgame-modal').waitFor();
        assert.ok(await modal.locator('[data-dialog-title]').evaluate(el => el === document.activeElement));
    });
    assert.deepEqual(errors,[]);
    console.log('Catan keyboard matrix: '+results.length+' conditions passed.');
    }
} finally {
    await writeFile(join(tmpdir(),process.env.CATAN_FEEDBACK_ONLY ? 'catan-feedback-results.json' : process.env.CATAN_PANEL_REFLOW_ONLY ? 'catan-panel-reflow-results.json' : 'catan-keyboard-results.json'),JSON.stringify({results,errors},null,2));
    await browser.close();
}
