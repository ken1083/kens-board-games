import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Search, RotateCcw, ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { rules as rulesLayout } from '@games/catan/shared/rules.js';
import { localizeGameRules } from '../i18n/gameCopy.js';

// Dev-only mockup: render the Simplified Chinese rulebook.
const rules = localizeGameRules('catan', rulesLayout, 'zh-CN');
import { RulesContent } from '../components/game/RulesContent.jsx';
import { RulesText } from '../components/game/RulesText.jsx';
import { searchRuleSections } from './rulesMockupSearch.js';
import './rulesMockup.css';

const defaults = { scene: 'menu', layout: 'continuous', directory: 'top', device: 'desktop',
    theme: 'light', font: '15', density: 'comfortable', emphasis: 'bold' };
const controls = [
    ['scene', '展示场景', [['menu', 'Game menu'], ['game', 'Game page']]],
    ['layout', '阅读布局', [['continuous', 'A · 连续章节'], ['single', 'B · 单章阅读']]],
    ['directory', '目录位置', [['top', '顶部折叠'], ['side', '侧边常驻']]],
    ['device', '预览宽度', [['desktop', '自适应桌面'], ['phone', '手机 · 390 px']]],
    ['theme', '规则主题', [['light', '浅色'], ['dark', '深色']]],
    ['font', '正文字号', [['15', '15 px · 当前'], ['17', '17 px'], ['19', '19 px']]],
    ['density', '信息密度', [['comfortable', '舒适'], ['compact', '紧凑']]],
    ['emphasis', '重点展示', [['none', '无强调'], ['bold', '局部加粗'], ['highlight', '加粗 + 高亮']]],
];

export default function RulesMockup() {
    const [options, setOptions] = useState(defaults);
    const [query, setQuery] = useState('');
    const [selected, setSelected] = useState(rules.sections[0].title);
    const readerRef = useRef(null);
    const matches = searchRuleSections(rules.sections, query);
    const active = matches.find(section => section.title === selected) || matches[0];
    const shown = options.layout === 'single' ? (active ? [active] : []) : matches;
    const reset = () => { setOptions(defaults); setQuery(''); setSelected(rules.sections[0].title); };
    const selectChapter = (section, index) => {
        setSelected(section.title);
        if (options.layout !== 'continuous') return;
        const reader = readerRef.current;
        const target = reader.querySelectorAll('.rr-section')[index];
        target.focus({ preventScroll: true });
        reader.scrollTop += target.getBoundingClientRect().top - reader.getBoundingClientRect().top
            - parseFloat(getComputedStyle(reader).paddingTop);
    };
    const activeIndex = matches.indexOf(active);

    const chapterButtons = <nav className="rml-chapters" aria-label="原型章节目录" style={{ '--rml-directory-rows': Math.ceil(matches.length / 2) }}>
        {matches.map((section, index) => <button type="button" key={section.title}
            aria-current={selected === section.title ? 'true' : undefined} onClick={() => selectChapter(section, index)}>
            <span>{String(index + 1).padStart(2, '0')}</span>{section.label || section.title}
        </button>)}
    </nav>;

    return <main className="rules-lab">
        <header className="rml-header">
            <div><p className="rml-eyebrow">CATAN / RULES LAB <span>交互原型</span></p>
                <h1>规则阅读，边看边试。</h1><p className="rml-subtitle">用同一份 Catan 规则，比较布局、查找和信息强调。</p></div>
            <div className="rml-links"><Link to="/catan">当前菜单 <ArrowUpRight size={16} /></Link>
                <Link to="/dev-ui/rules/formats">格式示例 <ArrowUpRight size={16} /></Link>
                <Link to="/dev/catan/mid-game?mode=view&seat=0">当前局内页面 <ArrowUpRight size={16} /></Link></div>
        </header>
        <div className="rml-workspace">
            <aside className="rml-controls" aria-label="原型设置">
                <div className="rml-controls-title"><h2><SlidersHorizontal size={17} /> 实验设置</h2>
                    <button type="button" onClick={reset} aria-label="还原所有设置"><RotateCcw size={17} /></button></div>
                <p>设置即时生效。可以先比较 A / B，再调整阅读细节。</p>
                <div className="rml-control-grid">{controls.map(([key, label, choices]) => <label key={key}>
                    <span>{label}</span><select aria-label={label} value={options[key]} onChange={event => setOptions({ ...options, [key]: event.target.value })}>
                        {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                </label>)}</div>
                <div className="rml-scope"><span className="rml-status-dot" /> 仅供设计测试<p>读取真实规则；不会创建房间或发送游戏动作。</p></div>
            </aside>

            <section className="rml-stage" aria-label="规则设计预览">
                <div className="rml-stage-bar"><span><BookOpen size={16} /> 实时预览</span>
                    <span>{options.scene === 'menu' ? 'Game menu' : 'Game page'} · {options.layout === 'continuous' ? '连续阅读' : '单章阅读'}</span></div>
                <div className="rml-canvas">
                    <div className={`rml-preview ${options.theme === 'dark' ? 'dark' : ''}`} data-device={options.device}
                        data-scene={options.scene} data-directory={options.directory} data-layout={options.layout}
                        data-density={options.density} data-emphasis={options.emphasis} style={{ '--rml-font': `${options.font}px` }}>
                        <div className="rml-preview-header"><span>⛰️ <strong>卡坦岛</strong><small>CATAN</small></span><span>规则预览</span></div>
                        <div className="rml-scene">
                            <aside className="rml-context">
                                {options.scene === 'menu' ? <><span className="rml-context-icon" aria-hidden="true">⛰️</span>
                                    <h2>探索卡坦岛</h2><p><RulesText text={rules.brief} /></p>
                                    <div className="rml-context-placeholder">加入 / 创建区域<small>这里保留菜单上下文</small></div></>
                                    : <><p className="rml-eyebrow">对局上下文</p><h2>主阶段</h2><p>查阅规则后，回到你的建造与交易。</p>
                                        <div className="rml-board-symbol" role="img" aria-label="Catan 棋盘占位示意"><span>⬡</span><span>⬡</span><span>⬡</span></div>
                                        <small>棋盘示意，不包含游戏操作</small></>}
                            </aside>
                            <section className="rml-panel" aria-label="Catan 规则原型">
                                <header className="rml-panel-header"><div><p className="rml-eyebrow">HOW TO PLAY</p><h2>游戏规则</h2></div>
                                    <span>{rules.sections.length} 个章节</span></header>
                                <div className="rml-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="搜索 Catan 规则"
                                    placeholder="搜索规则，例如：建造、强盗" value={query} onChange={event => setQuery(event.target.value)} />
                                    {query && <button type="button" onClick={() => setQuery('')}>清除</button>}</div>
                                <div className="rml-search-meta"><span role="status">{query ? `找到 ${matches.length} 个相关章节` : '选择章节，或输入关键词快速查阅'}</span>
                                    {!query && <div>{['建造', '强盗', '胜利'].map(term => <button type="button" key={term} onClick={() => setQuery(term)}>{term}</button>)}</div>}</div>
                                <div className="rml-reading-area">
                                    {matches.length > 0 && options.directory === 'side' && chapterButtons}
                                    <div className="rml-reading-column">
                                        <div className="rp-root rules-reader rml-reader" ref={readerRef} tabIndex={0} aria-label="原型规则正文"
                                            key={`${options.layout}:${query}:${options.layout === 'single' ? active?.title : ''}`}>
                                            {matches.length ? <RulesContent rules={{ ...rules, brief: '', sections: shown }} showBrief={false} /> :
                                                <div className="rml-empty"><Search size={26} /><h3>没有找到相关规则</h3><p>试试「交易」「村庄」或「发展卡」。</p>
                                                    <button type="button" onClick={() => setQuery('')}>查看全部章节</button></div>}
                                        </div>
                                        {matches.length > 0 && options.layout === 'single' && <footer className="rml-pagination">
                                            <button type="button" disabled={activeIndex === 0} onClick={() => setSelected(matches[activeIndex - 1].title)}>← 上一章</button>
                                            <span>{activeIndex + 1} / {matches.length}</span>
                                            <button type="button" disabled={activeIndex === matches.length - 1} onClick={() => setSelected(matches[activeIndex + 1].title)}>下一章 →</button>
                                        </footer>}
                                    </div>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
                <p className="rml-stage-note">这是功能与布局实验入口。搜索、字号、密度和高亮只影响此原型。</p>
            </section>
        </div>
    </main>;
}
