// Existing frozen scenario + actual Board. Only outbound game actions are held.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const shared = '/@fs/' + fileURLToPath(new URL('../../../shared/', import.meta.url)).replaceAll('\\', '/');
const theme = '/@fs/' + fileURLToPath(new URL('./components/theme.js', import.meta.url)).replaceAll('\\', '/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 320, height: 480 }, isMobile: true, hasTouch: true });
const session = await page.context().newCDPSession(page);
const results = [], errors = [];
page.on('pageerror', error => errors.push(error.message));
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function check(name, run) {
    try { await run(); results.push({ name, status: 'PASS' }); }
    catch (error) { results.push({ name, status: 'FAIL', message: error.message }); }
}
async function touch(from, to) {
    const points = list => list.map((p, id) => ({ ...p, id: id + 1, radiusX: 4, radiusY: 4, force: 1 }));
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) });
    for (let i = 1; i <= 8; i++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from.map((p, id) => ({
            x: p.x + (to[id].x - p.x) * i / 8, y: p.y + (to[id].y - p.y) * i / 8,
        }))) });
        await page.waitForTimeout(20);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle();
}
const transform = () => page.locator('.catan-map-layer').evaluate(el => el.style.transform);
async function inject(changes) {
    await page.evaluate(changes => {
        const state = structuredClone(window.mapBase);
        Object.assign(state, changes);
        window.mapInject(state); window.mapActions = [];
    }, changes);
    await settle();
}
async function resetMap() {
    const box = await page.locator('.catan-board-slot').boundingBox();
    await page.mouse.dblclick(box.x + 12, box.y + 12); await settle();
}
async function hex(q, r) {
    return page.evaluate(async ({ theme, q, r }) => {
        const { hexToPx } = await import(theme);
        const svg = document.querySelector('.catan-map-svg'), p = svg.createSVGPoint();
        Object.assign(p, hexToPx(q, r));
        const s = p.matrixTransform(svg.getScreenCTM());
        return { x: s.x, y: s.y };
    }, { theme, q, r });
}
async function dragRobber(to) {
    const from = await page.locator('.catan-robber-handle-hit').evaluate(el => {
        const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const before = await transform();
    await touch([from], [to]);
    assert.equal(await transform(), before, 'robber drag must not move the map');
}
try {
    await page.goto(base + '/dev/catan/mid-game?locale=zh-CN&mode=view&seat=0');
    await page.locator('.catan-canvas').waitFor();
    await page.evaluate(async shared => {
        const { socket } = await import('/src/core/services/socket.js');
        const { CLIENT_EVENTS, SERVER_EVENTS } = await import(shared + 'events.js');
        const emit = socket.emit.bind(socket);
        window.mapBase = structuredClone(window.__dev.getState());
        window.mapInject = state => window.__dev.inject(SERVER_EVENTS.GAME_STATE_UPDATED, state);
        window.mapActions = [];
        socket.emit = (event, ...args) => {
            if (event === CLIENT_EVENTS.GAME_ACTION) { window.mapActions.push(args[0]); return socket; }
            return emit(event, ...args);
        };
    }, shared);
    await page.locator('summary[aria-label^="展开或收起开发场景控制"]').evaluate(el => { el.parentElement.style.display = 'none'; });
    await check('wheel over map still zooms instead of scrolling page', async () => {
        const b = await page.locator('.catan-board-slot').boundingBox(), scroll = await page.evaluate(() => scrollY);
        await page.mouse.move(b.x+b.width/2, Math.min(400,b.y+b.height/2));
        await page.mouse.wheel(0,-100); await settle();
        assert.ok(await page.locator('.catan-map-layer').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a>1));
        assert.equal(await page.evaluate(() => scrollY),scroll);
        await resetMap();
        await page.mouse.wheel(0,100); await settle();
        assert.ok(await page.locator('.catan-map-layer').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a<1));
        assert.equal(await page.evaluate(() => scrollY),scroll);
        await resetMap();
    });
    await check('single finger pans map without scrolling S-P page or submitting', async () => {
        const b = await page.locator('.catan-board-slot').boundingBox(), before = await transform(), scroll = await page.evaluate(() => scrollY);
        await touch([{ x:b.x+b.width/2, y:Math.min(430,b.y+b.height/2) }], [{ x:b.x+b.width/2, y:Math.min(430,b.y+b.height/2)-75 }]);
        assert.equal(await page.evaluate(() => scrollY), scroll);
        assert.notEqual(await transform(), before);
        assert.deepEqual(await page.evaluate(()=>window.mapActions),[]);
    });
    await check('single finger outside map scrolls S-P page', async () => {
        const b = await page.locator('.catan-player-card').first().boundingBox(), before = await transform();
        await touch([{x:b.x+b.width/2,y:b.y+b.height-4}],[{x:b.x+b.width/2,y:b.y+b.height-64}]);
        assert.ok(await page.evaluate(() => scrollY > 15), 'page scrolls from player intel');
        assert.equal(await transform(), before);
    });
    await page.setViewportSize({ width:320, height:568 });
    await page.evaluate(() => scrollTo(0,0)); await resetMap();
    await check('two fingers pan without scrolling or zooming', async () => {
        const b = await page.locator('.catan-board-slot').boundingBox(), y = b.y+b.height/2;
        const from = [{x:b.x+b.width/2-25,y},{x:b.x+b.width/2+25,y}];
        const before = await transform(), scroll = await page.evaluate(() => scrollY);
        await touch(from,from.map(p=>({x:p.x+28,y:p.y+12})));
        assert.notEqual(await transform(), before);
        assert.match(await transform(), /scale\(1\)/);
        assert.equal(await page.evaluate(() => scrollY), scroll);
    });
    await resetMap();
    await check('pinch zooms without scrolling or dispatching actions', async () => {
        const b = await page.locator('.catan-board-slot').boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
        const scroll = await page.evaluate(() => scrollY);
        await touch([{x:x-25,y},{x:x+25,y}],[{x:x-40,y},{x:x+40,y}]);
        assert.ok(await page.locator('.catan-map-layer').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a > 1.4));
        assert.equal(await page.evaluate(() => scrollY),scroll);
        assert.deepEqual(await page.evaluate(()=>window.mapActions),[]);
    });
    const main = await page.evaluate(() => ({ phase:'MAIN_PHASE', pendingDiscards:undefined, pendingSteal:undefined, pendingGoldChoices:undefined }));
    const robber = { ...main, phase:'MOVE_ROBBER', robberHex:{q:0,r:0}, currentPlayerIndex:0 };
    for (const kind of ['same','outside','fog','friendly']) await check('invalid drop '+kind+' explains and does not submit', async () => {
        await inject(main); await resetMap();
        const changes = await page.evaluate(({robber,kind})=>{
            const state = structuredClone(window.mapBase);
            Object.assign(state,robber);
            if(kind==='fog') state.map.find(h=>h.q===-1&&h.r===0).terrain='FOG';
            if(kind==='friendly') {
                state.settings = {...state.settings,friendlyRobber:true};
                state.players.forEach(p=>p.score=5); state.players[1].score=2;
                state.settlements.push({q:-1,r:0,vertex:0,color:state.players[1].color});
            }
            return state;
        },{robber,kind});
        await inject(changes);
        await dragRobber(kind==='outside'?{x:4,y:4}:await hex(kind==='same'?0:-1,0));
        assert.equal(await page.getByRole('button',{name:'确认放置',exact:true}).count(),0);
        const notice = page.locator('.catan-robber-notice');
        assert.ok(await notice.isVisible(),'illegal drop has visible feedback');
        assert.match(await notice.textContent(), {same:/另|原/,outside:/陆地|地图/,fog:/迷雾|雾地/,friendly:/友善|保护/}[kind]);
        assert.deepEqual(await page.evaluate(()=>window.mapActions),[]);
    });
    for (const [width,height] of [[320,480],[320,568],[568,320],[550,501],[768,1024],[1024,600],[1440,900]]) {
        await page.setViewportSize({width,height}); await page.waitForTimeout(450);
        await page.locator('.catan-board-slot').scrollIntoViewIfNeeded();
        for (const [side,q,r] of [['left',-1,0],['right',1,0],['top',0,-1],['bottom',0,1]]) await check(`${width}x${height} ${side} confirmation stays visible`,async()=>{
            await inject(main); await resetMap(); await inject(robber);
            const b=await page.locator('.catan-board-slot').boundingBox(), p=await hex(q,r);
            const visible={left:Math.max(0,b.x),right:Math.min(width,b.x+b.width),top:Math.max(0,b.y),bottom:Math.min(height,b.y+b.height)};
            const target={x:side==='left'?visible.left+28:side==='right'?visible.right-28:(visible.left+visible.right)/2,
                y:side==='top'?visible.top+28:side==='bottom'?visible.bottom-28:(visible.top+visible.bottom)/2};
            const dx=target.x-p.x,dy=target.y-p.y;
            const start={x:dx<0?visible.right-18:visible.left+18,y:dy<0?visible.bottom-18:visible.top+18};
            await page.mouse.move(start.x,start.y); await page.mouse.down();
            await page.mouse.move(start.x+dx,start.y+dy,{steps:5}); await page.mouse.up(); await settle();
            await dragRobber(await hex(q,r));
            const confirm=page.getByRole('button',{name:'确认放置',exact:true});
            assert.equal(await confirm.count(),1,'a legal edge drop stages confirmation');
            const box=await confirm.evaluate(el=>{const r=el.parentElement.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};});
            assert.ok(box.left>=visible.left+7&&box.right<=visible.right-7&&box.top>=visible.top+7&&box.bottom<=visible.bottom-7,JSON.stringify({box,visible}));
            for(const name of ['确认放置','取消']) {
                const button=page.getByRole('button',{name,exact:true});
                assert.ok((await button.boundingBox()).height>=44,'44px control height');
                const coverage = await button.evaluate(el=>{
                    const r=el.getBoundingClientRect(), hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                    return { reachable:el.contains(hit), covering:hit?.outerHTML.slice(0,600) };
                });
                assert.ok(coverage.reachable,'control is not covered: '+coverage.covering);
            }
            assert.deepEqual(await page.evaluate(()=>window.mapActions),[]);
            await page.getByRole('button',{name:'取消',exact:true}).click();
            assert.equal(await confirm.count(),0);
            assert.deepEqual(await page.evaluate(()=>window.mapActions),[]);
        });
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(results,null,2));
    assert.equal(results.filter(r=>r.status==='FAIL').length,0);
} finally {
    await writeFile(join(tmpdir(),'catan-map-interaction-results.json'),JSON.stringify({results,errors},null,2));
    await browser.close();
}
