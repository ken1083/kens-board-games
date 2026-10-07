import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = process.env.CATAN_DEV_URL || 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const menu = page.locator('#game-more-menu');
const more = page.locator('button[aria-label="更多操作"]:visible');
async function aligned() {
    const button = await more.boundingBox(), box = await menu.boundingBox();
    assert.ok(Math.abs(box.x + box.width - button.x - button.width) <= 1, 'right edges align');
    assert.ok(Math.abs(box.y - button.y - button.height - 8) <= 1, 'menu opens 8px below invoker');
    assert.ok(box.x >= 8 && box.y + box.height <= page.viewportSize().height - 7, 'menu stays within viewport');
}
try {
    for (const [game, scenario] of [['catan','mid-game'],['battle_line','dense-battlefield'],['marrakech','opening'],['treasure_hunt','opening'],['no-thanks','fresh'],['for-sale','buying-turn'],['high-society','opening']]) {
        for (const [width,height] of [[300,650],[568,320],[1440,900]]) {
            await page.setViewportSize({width,height});
            await page.goto(base + '/dev/' + game + '/' + scenario + '?mode=view&seat=0');
            await more.waitFor();
            assert.equal(await more.count(), 1);
            await more.click(); await menu.waitFor(); await aligned();
            assert.equal(await menu.getByRole('button',{name:'复制房间号 DEV',exact:true}).count(),1);
            assert.equal(await menu.getByRole('button',{name:'回到大厅',exact:true}).count(),1);
            assert.equal(await menu.getByText('模式',{exact:true}).count(),game === 'battle_line' ? 1 : 0);
            if (game === 'battle_line') assert.equal(await menu.getByText('TACTICS',{exact:true}).count(),1);
            assert.ok(await more.evaluate(button => {
                const nav = button.closest('.gl-bar');
                return !nav.textContent.includes('// Room') && !nav.textContent.includes('TACTICS');
            }), 'room and mode are absent from nav identity');
            await page.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
        }
        await more.click(); await menu.waitFor();
        await page.setViewportSize({width:1360,height:850}); await aligned();
        await page.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
        if (game === 'catan') {
            for (const label of ['收起游戏中心','展开游戏中心']) {
                await page.getByRole('button',{name:label,exact:true}).click();
                await more.click(); await menu.waitFor(); await aligned();
                await page.screenshot({path:join(tmpdir(),'catan-more-'+label+'.png')});
                await page.keyboard.press('Escape');
            }
        }
        console.log(game + ': shared phone, landscape and desktop More passed');
    }
    await page.goto(base + '/dev/battle_line/endgame-winner?mode=view&seat=0');
    await more.click(); await menu.waitFor();
    assert.equal(await menu.getByText('CLASSIC',{exact:true}).count(),1);
    await page.keyboard.press('Escape');
    for (const [width,height] of [[320,568],[568,320],[1280,900]]) {
        await page.setViewportSize({width,height});
        await page.goto(base + '/dev/catan/mid-game?mode=view&seat=0');
        await more.click(); await menu.waitFor(); await aligned();
        await menu.getByRole('button',{name:'快捷键',exact:true}).click();
        const help=page.locator('.catan-keybindings-modal'); await help.waitFor();
        assert.ok(await help.evaluate(el => {
            const r=el.getBoundingClientRect();
            return r.left >= 7 && r.right <= innerWidth-7 && r.top >= 7 && r.bottom <= innerHeight-7 && el.scrollWidth <= el.clientWidth+1;
        }), 'responsive help bounds');
        await page.screenshot({path:join(tmpdir(),'catan-keybindings-redesign-'+width+'.png')});
        for (const label of ['回合操作','面板操作','关闭规则']) assert.ok(await help.getByRole('heading',{name:label}).count());
        const content=help.locator('.catan-keybindings-content');
        // A mouse/programmatic scroll does not prove keyboard access to help text.
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        assert.ok(await content.evaluate(el=>el===document.activeElement), 'Tab reaches the help scroll region');
        const before = await content.evaluate(el=>el.scrollTop);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('PageDown');
        await page.waitForFunction(()=>document.querySelector('.catan-keybindings-content').scrollTop>0);
        assert.ok(await content.evaluate(el=>el.scrollTop)>before, 'native keyboard scroll reveals lower help');
        await page.keyboard.press('Home');
        await page.waitForFunction(()=>document.querySelector('.catan-keybindings-content').scrollTop===0);
        await page.keyboard.press('Shift+Tab');
        assert.ok(await help.getByRole('button',{name:'关闭快捷键说明'}).evaluate(el=>el===document.activeElement));
        await page.keyboard.press('Tab');
        assert.ok(await content.evaluate(el=>el===document.activeElement));
        await page.keyboard.press('Enter');
        assert.ok(await help.isVisible(), 'Enter on help text does not close or submit');
        await content.evaluate(el=>{el.scrollTop=el.scrollHeight;});
        assert.ok(await help.getByText('快捷键何时暂停',{exact:true}).isVisible());
        await page.screenshot({path:join(tmpdir(),'catan-keybindings-redesign-bottom-'+width+'.png')});
        await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors,[]);
    console.log('All-game phone/landscape/desktop More; both Battle Line modes; Catan Hub; resize; three help layouts passed.');
} finally { await browser.close(); }
