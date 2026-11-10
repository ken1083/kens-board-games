import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { roomFeedbackKeys } from '../../src/i18n/roomCopy.js';
import { translate } from '../../src/i18n/runtime.js';
import { sceneChoices } from './fixtures.js';

const query = new URLSearchParams(location.search);
const controls = document.createElement('aside');
controls.id = 'room-draft-controls';
controls.style.cssText = 'position:relative;z-index:80;background:#fffbeb;color:#78350f;padding:10px 16px;font:13px/1.7 system-ui;display:flex;gap:12px;flex-wrap:wrap;align-items:center;border-bottom:1px solid #fcd34d';
const notice = document.createElement('strong');
notice.textContent = 'Room 三语 · 本地模拟'; controls.append(notice);
function picker(label, values, current, change) {
    const wrapper = document.createElement('label'); wrapper.textContent = label + ' ';
    const select = document.createElement('select');
    for (const [value, text] of values) select.add(new Option(text, value));
    select.value = current; select.onchange = () => change(select.value);
    wrapper.append(select); controls.append(wrapper);
}
picker('游戏', GAME_REGISTRY.map(game => [game.id, game.name_en]), location.pathname.split('/')[1], value => {
    location.href = '/' + value + '/DRAF?' + query;
});
picker('场景', sceneChoices, query.get('roomScene') || 'host-open', value => { query.set('roomScene', value); location.search = query; });
picker('重载语言', [['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English']], query.get('locale') || 'zh-CN', value => { query.set('locale', value); location.search = query; });
picker('模拟反馈', Object.entries(roomFeedbackKeys).map(([code, key]) => [code, translate(`room:feedback.${key}`, 'zh-CN')]), query.get('feedback') || 'host_only_start', value => {
    query.set('feedback', value); query.set('roomScene', 'server-feedback'); location.search = query;
});
const restore = document.createElement('button'); restore.textContent = '模拟恢复连接'; restore.onclick = () => window.__roomDraft?.reconnect(); controls.append(restore);
const reduce = document.createElement('button'); reduce.textContent = '模拟服务器缩至3人'; reduce.onclick = () => window.__roomDraft?.resize(3); controls.append(reduce);
const note = document.createElement('span'); note.textContent = '状态内切语言请用原页面设置（S）；数据与请求均为本地fixture。'; controls.append(note);
document.body.prepend(controls);
if (query.get('capture') === '1') {
    controls.style.display = 'none';
    const badge = document.createElement('small'); badge.textContent = '三语 · 本地模拟';
    badge.style.cssText = 'position:fixed;bottom:4px;right:8px;z-index:1000;background:#fff7ed;color:#9a3412;padding:2px 5px;border:1px solid #fed7aa;border-radius:4px;pointer-events:none;font:10px system-ui';
    document.body.append(badge);
}
