// Real server actions through existing live scenarios; intentionally delay outbound actions for busy checks.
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
const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
const results = [], errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(async shared => {
    const { socket } = await import('/src/core/services/socket.js');
    const { CLIENT_EVENTS, SERVER_EVENTS } = await import(shared + 'events.js');
    const observe = state => { window.keyboardLiveState = state; };
    socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, observe);
    window.liveActions = []; window.heldActions = []; window.holdActions = false;
    const emit = socket.emit.bind(socket);
    socket.emit = (event, ...args) => {
        if (event === CLIENT_EVENTS.GAME_ACTION) {
            window.liveActions.push(args[0]);
            if (window.holdActions) { window.heldActions.push(args); return socket; }
        }
        return emit(event, ...args);
    };
    window.flushKeyboardActions = () => {
        window.holdActions = false;
        for (const args of window.heldActions.splice(0)) emit(CLIENT_EVENTS.GAME_ACTION, ...args);
    };
}, shared);
async function check(scope, condition, action) {
    try { await action(); results.push({ scope, condition, status: 'PASS' }); }
    catch (e) { results.push({ scope, condition, status: 'FAIL', message: e.message }); throw e; }
}
const state = () => page.evaluate(() => window.keyboardLiveState);
const own = async () => (await state()).players[0];
const sum = player => Object.values(player.resources || {}).reduce((a,b) => a+b, 0);
async function activate(button, key = 'Enter') { await button.focus(); await page.keyboard.press(key); }
// Narrow docks fold owned development cards into <details>; open it from the keyboard first.
async function devCard(type) {
    const folded = page.locator('.catan-mobile-dev');
    if (await folded.count() && await folded.isVisible() && !await folded.evaluate(node => node.open)) await activate(folded.locator('summary'));
    const card = page.locator(`[data-dev-type="${type}"]:visible`);
    await card.first().waitFor();
    return card;
}
async function hold() { await page.evaluate(() => { window.holdActions = true; window.liveActions = []; }); }
async function guard(scope, panel) {
    await check(scope, 'submitted action: Escape/close blocked and no duplicate; unchanged hand until acknowledgement', async () => {
        const before = await own();
        const dialog = panel.locator('xpath=..');
        await page.waitForFunction(() => document.querySelector('dialog[open][aria-busy="true"]'));
        const close = panel.getByRole('button', { name: /关闭|取消/ }).first();
        assert.ok(await close.isDisabled());
        await page.keyboard.press('Escape');
        assert.ok(await panel.isVisible());
        const count = await page.evaluate(() => window.liveActions.length);
        await panel.locator('[data-dialog-title]').focus();
        for (const key of ['Tab', 'Shift+Tab']) await page.keyboard.press(key);
        assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
        await panel.locator('[data-dialog-title]').focus();
        assert.ok(await panel.evaluate(el => el.querySelector('[data-dialog-title]') === document.activeElement));
        for (const key of ['Enter', 'Space', 'r', 'e']) await page.keyboard.press(key);
        assert.equal(await page.evaluate(() => window.liveActions.length), count, JSON.stringify(await page.evaluate(() => window.liveActions)));
        assert.deepEqual((await own()).resources, before.resources);
    });
    await page.evaluate(() => window.flushKeyboardActions());
}
try {
    await page.goto(base + '/dev/catan/panel-workbench?locale=zh-CN&mode=live&seat=0&speed=100');
    const discard = page.locator('.catan-discard-modal');
    await discard.waitFor();
    await page.waitForFunction(() => window.keyboardLiveState?.pendingDiscards);
    const initial = await own();
    await check('discard live', 'Escape preserves obligation; Space reopens with reset selection', async () => {
        await activate(discard.getByRole('button', { name: '添加木材到选择弃牌' }));
        await page.keyboard.press('Escape');
        await discard.waitFor({ state: 'hidden' });
        assert.equal((await state()).pendingDiscards[initial.id], 5);
        await page.waitForFunction(() => document.activeElement?.matches('.catan-end-turn'));
        await activate(page.locator('.catan-end-turn'), 'Space');
        assert.ok(await discard.getByRole('button', { name: '弃牌', exact: true }).isDisabled());
    });
    for (const resource of ['砖块','砖块','羊毛','矿石','木材']) await activate(discard.getByRole('button', { name: '添加'+resource+'到选择弃牌' }));
    await hold();
    await activate(discard.getByRole('button', { name: '弃牌', exact: true }), 'Space');
    await guard('discard live', discard);
    await page.locator('[data-catan-robber-reminder]:visible').first().waitFor();
    assert.equal(sum(await own()), sum(initial)-5);
    results.push({ scope:'discard live', condition:'authoritative hand loses exactly five cards', status:'PASS' });
    // Map placement still uses the existing drag interaction; this feature covers panels.
    const handle = await page.locator('div[style*="cursor: grab"]').first().boundingBox();
    const target = await page.evaluate(async front => {
        const { hexToPx } = await import(front+'components/theme.js');
        const svg = document.querySelector('.catan-map-svg'), p=svg.createSVGPoint(), coord=hexToPx(-1,1);
        p.x=coord.x; p.y=coord.y;
        const result=p.matrixTransform(svg.getScreenCTM()); return { x:result.x,y:result.y };
    }, front);
    await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
    await page.mouse.down(); await page.mouse.move(target.x,target.y,{steps:8}); await page.mouse.up();
    await activate(page.getByRole('button',{name:'确认放置'}));
    const steal = page.locator('.catan-steal-modal'); await steal.waitFor();
    await check('steal live','Escape preserves candidates; Enter reopens',async()=>{
        const before=structuredClone((await state()).pendingSteal);
        await page.keyboard.press('Escape'); await steal.waitFor({state:'hidden'});
        assert.deepEqual((await state()).pendingSteal,before);
        await activate(page.locator('.catan-end-turn')); await steal.waitFor();
    });
    const preSteal = await own();
    await hold(); await activate(steal.locator('.catan-steal-target').first(),'Space');
    await guard('steal live',steal); await steal.waitFor({state:'hidden'});
    assert.equal(sum(await own()),sum(preSteal)+1);
    results.push({scope:'steal live',condition:'authoritative hand gains exactly one card; task resolves',status:'PASS'});
    await page.waitForFunction(()=>document.activeElement?.matches('.catan-end-turn'));
    const trade = page.locator('.catan-trade-modal');
    await activate(page.locator('[data-action="trade"]'),'Space');
    await activate(trade.getByRole('button',{name:'添加木材到你出'}));
    await activate(trade.getByRole('button',{name:'添加矿石到你要'}),'Space');
    await hold(); await activate(trade.getByRole('button',{name:'发送方案'}));
    await guard('proposal live',trade);
    await trade.getByRole('button',{name:'成交',exact:true}).first().waitFor({timeout:15000});
    await check('proposal live','Escape preserves server offer and red dot; keyboard reopens',async()=>{
        const before=(await state()).pendingTrade;
        await page.keyboard.press('Escape'); await trade.waitFor({state:'hidden'});
        assert.deepEqual((await state()).pendingTrade,before);
        assert.equal(await page.locator('[data-action="trade"] .catan-trade-notification').count(),1);
        await activate(page.locator('[data-action="trade"]'),'Space'); await trade.waitFor();
    });
    const preTrade=await own();
    await hold(); await activate(trade.getByRole('button',{name:'成交',exact:true}).first(),'Space');
    await guard('confirm live',trade);
    await trade.getByText('你出',{exact:true}).waitFor();
    await check('confirm live','server exchanges exactly the offered resources',async()=>{
        assert.equal((await own()).resources.WOOD,preTrade.resources.WOOD-1);
        assert.equal((await own()).resources.ORE,preTrade.resources.ORE+1);
        assert.ok(!(await state()).pendingTrade);
    });
    await activate(trade.getByRole('button',{name:'银行/港口',exact:true}));
    await activate(trade.getByRole('button',{name:'选择小麦作为出牌资源'}));
    await activate(trade.getByRole('button',{name:'添加砖块到要换的资源'}),'Space');
    const preBank=await own(), rate=preBank.bankRates.WHEAT;
    await hold(); await activate(trade.getByRole('button',{name:'交换',exact:true}));
    await guard('bank live',trade);
    await page.waitForFunction(()=>!document.querySelector('dialog[aria-busy="true"]'));
    await check('bank live','server debits actual port/bank rate and gives one chosen card',async()=>{
        assert.equal((await own()).resources.WHEAT,preBank.resources.WHEAT-rate);
        assert.equal((await own()).resources.BRICK,preBank.resources.BRICK+1);
    });
    await page.keyboard.press('Escape');
    const monoCard=await devCard('MONOPOLY');
    const beforeMono=await own();
    await activate(monoCard);
    const picker=page.locator('.catan-resource-picker');
    await page.keyboard.press('Escape');
    assert.equal((await own()).devCards.filter(c=>c.type==='MONOPOLY').length,beforeMono.devCards.filter(c=>c.type==='MONOPOLY').length);
    await activate(await devCard('MONOPOLY'),'Space');
    await hold(); await activate(picker.getByRole('button',{name:'矿石',exact:true}));
    await guard('Monopoly live',picker); await picker.waitFor({state:'hidden'});
    await check('Monopoly live','cancel preserves card; successful keyboard choice consumes one',async()=>{
        assert.equal((await own()).devCards.filter(c=>c.type==='MONOPOLY').length,beforeMono.devCards.filter(c=>c.type==='MONOPOLY').length-1);
        assert.ok((await own()).resources.ORE>=beforeMono.resources.ORE);
    });

    // Host desktop More retains the existing three confirmations.
    await page.setViewportSize({width:1280,height:900});
    for(const name of ['重开一局','终止游戏','返回大厅']) {
        await check('desktop More live',name+' appears only in More and requires confirmation',async()=>{
            const more=page.locator('button[aria-label="更多操作"]:visible');
            await activate(more); const menu=page.locator('#game-more-menu');
            assert.equal(await menu.getByRole('button',{name,exact:true}).count(),1);
            await page.screenshot({path:join(tmpdir(),'catan-desktop-more.png')});
            await activate(menu.getByRole('button',{name,exact:true}));
            const confirm=page.locator('[role="dialog"][aria-modal="true"]').filter({has:page.getByRole('button',{name:'取消',exact:true})});
            await confirm.waitFor();
            const count=await page.evaluate(()=>window.liveActions.length);
            for(const key of ['r','e']) await page.keyboard.press(key);
            assert.equal(await page.evaluate(()=>window.liveActions.length),count);
            await activate(confirm.getByRole('button',{name:'取消',exact:true}));
            await confirm.waitFor({state:'hidden'});
            assert.equal((await state()).phase,'MAIN_PHASE');
        });
    }

    await page.setViewportSize({width:320,height:568});
    await page.goto(base+'/dev/catan/resource-shortage?locale=zh-CN&mode=live&seat=0');
    await picker.waitFor();
    await page.waitForFunction(()=>window.keyboardLiveState?.pendingGoldChoices);
    const beforeGold=await own(), owed=(await state()).pendingGoldChoices[beforeGold.id];
    await page.keyboard.press('Escape');
    assert.equal((await state()).pendingGoldChoices[beforeGold.id],owed);
    await activate(page.locator('.catan-end-turn'),'Space');
    await hold(); await activate(picker.getByRole('button',{name:'羊毛',exact:true}));
    await guard('Gold live',picker);
    await page.waitForFunction(()=>!document.querySelector('dialog[aria-busy="true"]'));
    await check('Gold live','one confirmed resource per click, remaining count and receipt update',async()=>{
        assert.equal((await own()).resources.SHEEP,beforeGold.resources.SHEEP+1);
        assert.equal((await state()).pendingGoldChoices[beforeGold.id],owed-1);
        assert.ok(await picker.getByText(/已领取 1 张/).count());
    });
    await activate(picker.getByRole('button',{name:'羊毛',exact:true}),'Space');
    await picker.waitFor({state:'hidden'});
    assert.equal((await own()).resources.SHEEP,beforeGold.resources.SHEEP+2);

    await page.goto(base+'/dev/catan/plenty-shortage-half-hidden?locale=zh-CN&mode=live&seat=0');
    await page.waitForFunction(()=>window.keyboardLiveState?.phase==='MAIN_PHASE');
    const plentyCard=await devCard('YEAR_OF_PLENTY');
    const beforePlenty=await own(), devCount=beforePlenty.devCards.filter(c=>c.type==='YEAR_OF_PLENTY').length;
    await activate(plentyCard);
    await activate(picker.getByRole('button',{name:'木材',exact:true}));
    await page.keyboard.press('Escape');
    assert.equal((await own()).devCards.filter(c=>c.type==='YEAR_OF_PLENTY').length,devCount);
    await activate(await devCard('YEAR_OF_PLENTY'),'Space');
    await activate(picker.getByRole('button',{name:'木材',exact:true}));
    await hold(); await activate(picker.getByRole('button',{name:'木材',exact:true}),'Space');
    await guard('Plenty rejected live',picker);
    await picker.getByRole('alert').waitFor();
    await check('Plenty rejected live','insufficient hidden-bank combination consumes nothing; error unlocks retry',async()=>{
        assert.deepEqual((await own()).resources,beforePlenty.resources);
        assert.equal((await own()).devCards.filter(c=>c.type==='YEAR_OF_PLENTY').length,devCount);
        assert.ok(await picker.getByRole('button',{name:'取消',exact:true}).isEnabled());
    });
    await activate(picker.getByRole('button',{name:'木材',exact:true}));
    await hold(); await activate(picker.getByRole('button',{name:'小麦',exact:true}),'Space');
    await guard('Plenty successful live',picker); await picker.waitFor({state:'hidden'});
    assert.equal((await own()).resources.WOOD,beforePlenty.resources.WOOD+1);
    assert.equal((await own()).resources.WHEAT,beforePlenty.resources.WHEAT+1);
    assert.equal((await own()).devCards.filter(c=>c.type==='YEAR_OF_PLENTY').length,devCount-1);
    results.push({scope:'Plenty successful live',condition:'retry grants exactly the valid combination and consumes one card',status:'PASS'});
    assert.deepEqual(errors,[]);
    console.log('Catan live keyboard: '+results.length+' conditions passed.');
} finally {
    await writeFile(join(tmpdir(),'catan-keyboard-live-results.json'),JSON.stringify({results,errors},null,2));
    await browser.close();
}
