import { useTheme } from '@core/contexts/ThemeContext';
import ThemeToggle from '@/components/ThemeToggle';
import { CARD_TYPES, DISGRACES, MONEY_DECK } from '../shared/constants.js';
import { StatusFace, MoneyChip, CardBack } from './CardAssets.jsx';
import './asset-gallery.css';

const statusCards = [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `lux${i + 1}`, type: CARD_TYPES.LUXURY, value: i + 1, green: false, label: `奢侈品 ${i + 1}` })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `prestige${i + 1}`, type: CARD_TYPES.PRESTIGE, green: true, label: `声望 ${i + 1} / 3 · 绿牌` })),
    { id: 'fauxpas', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.FAUX_PAS, green: false, label: '失礼' },
    { id: 'passe', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.PASSE, green: false, label: '过气' },
    { id: 'scandale', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.SCANDALE, green: true, label: '丑闻 · 绿牌' },
];

export default function AssetGallery() {
    const { theme } = useTheme();
    return <main className="hsa-theme hsa-gallery" data-theme={theme}>
        <div className="hsa-gallery-content">
            <header className="hsa-gallery-header">
                <div><span className="hsa-eyebrow">HIGH SOCIETY / ASSET COLLECTION</span><h1>沙龙藏品</h1><p>完整素材清单 · 优化版身份牌与圆形筹码</p></div>
                <ThemeToggle className="min-h-11 min-w-11" />
            </header>
            <section aria-labelledby="hsa-status-title">
                <div className="hsa-section-head"><h2 id="hsa-status-title">全部身份牌 · 16 张</h2><span>10 张奢侈品 · 3 张声望 · 3 张耻辱牌</span></div>
                <div className="hsa-face-grid">{statusCards.map(card => <figure key={card.id} data-status-id={card.id}><StatusFace card={card} /><figcaption>{card.label}</figcaption></figure>)}</div>
                <p className="hsa-gallery-note">9 号采用优化版画框与原版人物。绿色菱形标记四张绿牌；丑闻同时保留红色惩罚语义。</p>
            </section>
            <section aria-labelledby="hsa-chip-title">
                <div className="hsa-section-head"><h2 id="hsa-chip-title">全部筹码 · 11 个面额</h2><span>每位玩家一套 · 合计 106</span></div>
                <div className="hsa-chip-grid">{MONEY_DECK.map(value => <figure key={value} data-chip-value={value}><MoneyChip value={value} /><figcaption>{value}</figcaption></figure>)}</div>
            </section>
            <section aria-labelledby="hsa-back-title">
                <div className="hsa-section-head"><h2 id="hsa-back-title">背面</h2><span>统一牌背与筹码背面</span></div>
                <div className="hsa-back-grid"><figure><CardBack /><figcaption>身份牌牌背</figcaption></figure><figure><MoneyChip hidden /><figcaption>筹码背面</figcaption></figure></div>
            </section>
            <section aria-labelledby="hsa-mini-title">
                <div className="hsa-section-head"><h2 id="hsa-mini-title">缩小版</h2><span>保留面值、牌型颜色与绿牌标记</span></div>
                <div className="hsa-compact-catalogue" aria-label="全部缩小身份牌">{statusCards.map(card => <StatusFace key={card.id} card={card} compact />)}</div>
                <div className="hsa-compact-catalogue" aria-label="全部缩小筹码">{MONEY_DECK.map(value => <MoneyChip key={value} value={value} compact />)}</div>
            </section>
            <section aria-labelledby="hsa-state-title">
                <div className="hsa-section-head"><h2 id="hsa-state-title">筹码操作状态</h2><span>外观示例</span></div>
                <div className="hsa-state-grid">{['可用', '已选中', '不可操作'].map((label, i) => <figure key={label}><div className={`hsa-chip-state${i === 1 ? ' hsa-chip-selected' : ''}${i === 2 ? ' hsa-chip-disabled' : ''}`}><MoneyChip value={20} /></div><figcaption>{label}</figcaption></figure>)}</div>
            </section>
        </div>
    </main>;
}
