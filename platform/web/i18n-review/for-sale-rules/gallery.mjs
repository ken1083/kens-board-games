import { readFile, writeFile } from 'node:fs/promises';
import { relative } from 'node:path';

const style = process.argv.includes('--treasure-hunt-style');
const treasure = style || process.argv.includes('--treasure-hunt');
const marrakech = process.argv.includes('--marrakech');
const noThanks = process.argv.includes('--no-thanks');
const highSociety = process.argv.includes('--high-society');
const battleLine = process.argv.includes('--battle-line');
const claimsOnly = battleLine && process.argv.includes('--claims-only');
const game = battleLine ? 'battle-line' : highSociety ? 'high-society' : noThanks ? 'no-thanks' : marrakech ? 'marrakech' : treasure ? 'treasure-hunt' : 'for-sale';
const name = battleLine ? 'Battle Line' : highSociety ? 'High Society' : noThanks ? 'No Thanks!' : marrakech ? '马拉喀什' : treasure ? '寻宝之战' : 'For Sale';
const scenario = battleLine ? 'keyboard-classic' : highSociety ? 'opening' : noThanks ? 'fresh' : marrakech ? 'opening' : treasure ? 'playing' : 'full-hand';
const review = `${game}-rules${style ? '-style' : ''}`;
const output = `.browser-check/${review}-applied`;
const beforeDirectory = (battleLine ? process.env.BATTLE_LINE_RULES_BEFORE_DIR
    : highSociety ? process.env.HIGH_SOCIETY_RULES_BEFORE_DIR
    : noThanks ? process.env.NO_THANKS_RULES_BEFORE_DIR : marrakech ? process.env.MARRAKECH_RULES_BEFORE_DIR
    : treasure ? process.env.TREASURE_HUNT_RULES_BEFORE_DIR : process.env.FOR_SALE_RULES_BEFORE_DIR)
    || `.browser-check/${review}-before`;
const before = JSON.parse(await readFile(`${beforeDirectory}/results.json`, 'utf8'));
const beforePrefix = relative(output, beforeDirectory).replaceAll('\\', '/') + '/';
const after = JSON.parse(await readFile(`${output}/results.json`, 'utf8'));
const base = battleLine ? (process.env.BATTLE_LINE_DEV_URL || 'http://127.0.0.1:5210')
    : highSociety ? (process.env.HIGH_SOCIETY_DEV_URL || 'http://127.0.0.1:5201')
    : noThanks ? (process.env.NO_THANKS_DEV_URL || 'http://127.0.0.1:5197')
    : marrakech ? (process.env.MARRAKECH_DEV_URL || 'http://127.0.0.1:5197')
    : (treasure ? process.env.TREASURE_HUNT_DEV_URL : process.env.FOR_SALE_DEV_URL) || 'http://127.0.0.1:5194';
const locales = ['zh-CN', 'zh-TW', 'en'];
const chapters = claimsOnly ? { claim: '申领旗帜', 'claim-limit': '申领限制' }
    : battleLine
    ? { intro: '简介 / 规则书 PDF', goal: '目标', setup: '准备', turn: '回合', formations: '阵型', comparison: '阵型判定', claim: '申领旗帜', 'claim-limit': '申领限制', discard: '弃牌', exhaustion: '牌已耗尽', tactics: '战术模式', morale: '士气牌', environment: '环境牌', guile: '诡计牌', source: '来源' }
    : highSociety
    ? { intro: '简介 / 规则书 PDF', goal: '目标', setup: '准备', 'normal-auction': '正常竞拍', 'reverse-auction': '逆向竞拍', 'special-cards': '特殊牌', end: '结束', scoring: '结算', source: '来源' }
    : noThanks
    ? { intro: '简介 / 规则书 PDF', goal: '目标', setup: '准备', turn: '回合', end: '结束', scoring: '计分', ties: '同分', visibility: '房间设置', source: '来源' }
    : marrakech
    ? { intro: '简介 / 规则书 PDF', setup: '准备', movement: '移动阿萨姆', payment: '付款与破产', placement: '铺设地毯', scoring: '结束与计分', source: '来源' }
    : treasure
    ? { intro: '简介', board: '棋盘', setup: '准备', 'place-obstacle': '放置障碍', move: '移动', 'find-treasure': '找到宝藏', deadlock: '死锁结算', source: '来源' }
    : { intro: '简介 / 规则书 PDF', cards: '卡牌', setup: '准备', buying: '购买', selling: '出售', scoring: '结算', visibility: '公开与隐藏信息', source: '来源' };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const url = (surface, locale, id) => `${base}${surface === 'menu' ? `/${game}?` : `/dev/${game}/${scenario}?mode=view&seat=0&capture=1&`}locale=${locale}&rulesChapter=${id}`;
const images = (items, prefix = '') => items.map(item => `<a href="${prefix}${item.png}"><img loading="lazy" alt="${escape(`${item.surface} ${item.id} ${item.locale} part ${item.part + 1}`)}" src="${prefix}${item.png}"></a>`).join('');
const previousGoal = before.captures.some(item => item.id === 'goal');
const matching = (key, id) => id === 'intro' ? ['rules.brief', 'rules.rulebookLabel', 'common:rules.pdf', 'common:rules.pdfNote'].includes(key)
    : id === 'source' ? key === 'rules.source' : key.startsWith(`rules.chapters.${id}.`);
const title = claimsOnly ? `${name} · 申领规则三语对照` : `${name} · 完整规则三语对照`;
const visibleBefore = before.captures.filter(item => item.locale === 'zh-CN' && item.id in chapters);
const visibleAfter = after.captures.filter(item => item.id in chapters);
const visibleSources = after.sources.filter(source => Object.keys(chapters).some(id => matching(source.key, id)));
await writeFile(`${output}/index.html`, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<style>body{max-width:1700px;margin:auto;padding:24px;font:15px/1.6 system-ui;background:#f3f5f7;color:#172033}a{color:#1753a0}section{border-top:2px solid #b7c4d6;margin-top:28px;padding-top:12px}.comparison{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.locales{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}article{min-width:0;background:white;border:1px solid #ccd4dc;border-radius:10px;padding:12px}img{width:100%;display:block;margin-bottom:8px}code{overflow-wrap:anywhere}.source{border-bottom:1px solid #ddd;padding:10px 0}.source p{margin:4px 0}summary{cursor:pointer}nav a{margin-right:12px}@media(max-width:1100px){.comparison{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){.comparison,.locales{grid-template-columns:1fr}}</style>
<h1>${title}</h1>${claimsOnly ? '' : `<p>菜单与局内规则共用三语简介、${Object.keys(chapters).length - 2} 个章节和来源说明。${treasure ? '' : '规则书 PDF 在两个入口均可打开。'}</p>`}
<p>四栏依次为修改前、zh-CN、zh-TW、en。修改前以简中显示一次。长章节有多张重叠截图，请逐张往下看。本页展示 ${visibleBefore.length} 张修改前截图、${visibleAfter.length} 张三语正文截图${claimsOnly ? '' : `和 ${after.checks.filter(item => item.png).length} 张视口补充截图`}。</p>
<p>每章的场景链接会自动打开规则面板并定位到该章，可以调整视口。展开「全部文案 / 文件行号」可查看 ${visibleSources.length} 条语言条目的来源。</p>
<nav>${['menu', 'game'].map(surface => `<a href="#${surface}-${Object.keys(chapters)[0]}">${surface === 'menu' ? '菜单规则' : '局内规则'}</a>`).join('')}</nav>
${battleLine ? `<nav>${Object.entries(chapters).map(([id, title]) => `<a href="#menu-${id}">${title}</a>`).join('')}</nav>` : ''}
${['menu', 'game'].map(surface => Object.entries(chapters).map(([id, title]) => `<section id="${surface}-${id}"><h2>${surface === 'menu' ? '菜单' : '局内'} · ${escape(title)}</h2><div class="comparison"><article><h3>修改前 · zh-CN</h3><p>${highSociety && id === 'goal' && !previousGoal ? '原先没有独立的目标章节' : '本轮修改前的实际页面'}</p>${images(before.captures.filter(item => item.surface === surface && item.id === id && item.locale === 'zh-CN'), beforePrefix)}</article>${locales.map(locale => `<article><h3>${locale}</h3><p><a target="_blank" href="${escape(url(surface, locale, id))}">打开本章，调整视口</a></p>${images(after.captures.filter(item => item.surface === surface && item.id === id && item.locale === locale))}<details><summary>全部文案 / 文件行号</summary>${after.sources.filter(source => source.locale === locale && matching(source.key, id)).map(source => `<div class="source"><code>${escape(source.key)}</code><p>${escape(source.value)}</p><a href="/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/${source.file}#L${source.line}"><code>D:/OnlineGames/.worktrees/bilingual-i18n/${source.file}:${source.line}</code></a></div>`).join('')}</details></article>`).join('')}</div></section>`).join('')).join('')}
${claimsOnly ? '' : `<section id="widths"><h2>300px / 1440px 补充</h2><div class="locales">${after.checks.filter(item => item.png).map(item => `<article><h3>${item.surface} · ${item.locale} · ${item.width}px</h3><a href="${item.png}"><img loading="lazy" src="${item.png}" alt="${escape(`${item.surface} ${item.locale} ${item.width}px`)}"></a></article>`).join('')}</div></section>
<section><h2>检查记录</h2><p><a href="results.json">截图、目录保留与行号索引</a>${battleLine ? '' : highSociety ? ' · <a href="../high-society-feedback-review/settlement/index.html">上一轮结算记录</a>' : noThanks ? ' · <a href="../no-thanks-toast/index.html">上一轮错误通知</a> · <a href="../no-thanks-feedback-applied/index.html">错误与公开记录</a>' : marrakech ? ' · <a href="../public-records-audit/index.html#marrakech">上一轮公开记录</a>' : treasure ? ' · <a href="../game-feedback-review-followup/index.html">上一轮错误与公开记录</a>' : ' · <a href="state-results.json">目录、章节和手牌保留检查</a> · <a href="../for-sale-rules-apply/tests.log">完整测试日志</a> · <a href="../for-sale-feedback-applied/index.html">上一轮错误与公共记录</a>'}</p></section>`}</html>`);
console.log(JSON.stringify({ gallery: `${output}/index.html`, sources: visibleSources.length }));
