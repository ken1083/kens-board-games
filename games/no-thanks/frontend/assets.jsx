// No Thanks! — visual asset primitives, ported from the user's HTML demo
// (nothanks-game.html is the source of truth; nothanks-asset-kit.html informs
// palette/tokens). Dark petrol + gold, Fraunces numerals. Single source of
// truth for cards / chip / run groups — Board and the dev AssetGallery both
// import from here. Designed mobile-first; sizes are driven by a width prop.
import { useId } from 'react';

// ─── Design tokens ─────────────────────────────────────────────────────────
export const HUE = 188;              // petrol
export const GOLD = '#D9AE52';
export const INK = '#F2E9D4';        // parchment numerals
// Flat brass chip palette (the in-game chip; the kit's volumetric chip is deferred).
export const BRASS = { hi: '#F6DDA0', base: '#D9AE52', mid: '#B98730', rim: '#7E561B' };
// Board surface tokens (petrol bg, gold hairlines) for consumers that theme a panel.
export const THEME = {
    bg0: '#07100F', bg1: '#0c1a19', surface: '#102826',
    ink: '#cdd8d6', gold: GOLD, line: 'rgba(217,174,82,.2)',
    fontUi: "'Archivo', sans-serif", fontDisplay: "'Fraunces', serif",
};

// Value-graded: a card runs darker + more saturated as its number climbs 3→35,
// so risk reads at a glance while staying one cohesive theme colour.
export function cardColors(v) {
    const t = (v - 3) / 32;
    const s = 24 + (46 - 24) * t;
    const l = 39 + (12 - 39) * t;
    return {
        fill: `hsl(${HUE} ${s}% ${l}%)`,
        fillHi: `hsl(${HUE} ${s}% ${l + 9}%)`,
        edge: `hsl(${HUE} ${s}% ${Math.min(l + 22, 64)}% / .55)`,
        shadow: `hsl(${HUE} ${s}% ${Math.max(l - 8, 6)}%)`,
    };
}

const CARD_RATIO = 1.4; // 200 × 280 viewBox

// ─── Number card (face) — value-graded, Fraunces numerals, gold tick ─────────
export function NumberCard({ value, width = 40, style, decorative = false }) {
    const gid = useId();
    const c = cardColors(value);
    return (
        <svg width={width} height={width * CARD_RATIO} viewBox="0 0 200 280" aria-hidden={decorative || undefined}
             xmlns="http://www.w3.org/2000/svg"
             style={{ display: 'block', borderRadius: width * 0.11,
                      filter: 'drop-shadow(0 6px 12px rgba(0,0,0,.4))', ...style }}>
            <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={c.fillHi} />
                    <stop offset=".5" stopColor={c.fill} />
                    <stop offset="1" stopColor={c.shadow} />
                </linearGradient>
            </defs>
            <rect x="2" y="2" width="196" height="276" rx="16" fill={`url(#${gid})`} />
            <rect x="9" y="9" width="182" height="262" rx="11" fill="none" stroke={c.edge} strokeWidth="1" />
            <text x="16" y="56" fontFamily="Fraunces" fontWeight="500" fontSize="48" fill={INK}>{value}</text>
            <text x="16" y="56" fontFamily="Fraunces" fontWeight="500" fontSize="48" fill={INK}
                  transform="rotate(180 100 140)">{value}</text>
            <text x="100" y="158" fontFamily="Fraunces" fontWeight="300" fontSize="84" fill={INK}
                  opacity=".85" textAnchor="middle" dominantBaseline="middle" letterSpacing="-2">{value}</text>
            <rect x="84" y="190" width="32" height="1.4" fill={GOLD} opacity=".5" />
        </svg>
    );
}

// ─── Card back — petrol radial + gold medallion ──────────────────────────────
export function CardBack({ width = 40, style }) {
    const gid = useId();
    const dark = `hsl(${HUE} 46% 10%)`;
    const dark2 = `hsl(${HUE} 42% 14%)`;
    return (
        <svg width={width} height={width * CARD_RATIO} viewBox="0 0 200 280"
             xmlns="http://www.w3.org/2000/svg"
             style={{ display: 'block', borderRadius: width * 0.11,
                      filter: 'drop-shadow(0 6px 12px rgba(0,0,0,.4))', ...style }}>
            <defs>
                <radialGradient id={gid} cx="50%" cy="42%" r="72%">
                    <stop offset="0" stopColor={dark2} />
                    <stop offset="1" stopColor={dark} />
                </radialGradient>
            </defs>
            <rect x="2" y="2" width="196" height="276" rx="16" fill={`url(#${gid})`} />
            <rect x="14" y="14" width="172" height="252" rx="9" fill="none" stroke={GOLD} strokeWidth="1" opacity=".55" />
            <g transform="translate(100 140)" fill="none" stroke={GOLD} opacity=".7">
                <circle r="46" strokeWidth="1" />
                <circle r="34" strokeWidth=".7" opacity=".7" />
                <rect x="-30" y="-30" width="60" height="60" strokeWidth=".7" transform="rotate(45)" opacity=".7" />
                <path d="M0 -20 L5 -5 L20 0 L5 5 L0 20 L-5 5 L-20 0 L-5 -5 Z" fill={GOLD} stroke="none" opacity=".85" />
                <circle r="3" fill={dark} stroke="none" />
            </g>
        </svg>
    );
}

// ─── Chip — flat brass coin (count is rendered as adjacent text by consumers) ─
export function ChipIcon({ size = 24, style }) {
    const gid = useId();
    const p = BRASS;
    return (
        <svg width={size} height={size} viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"
             style={{ display: 'block', ...style }}>
            <defs>
                <radialGradient id={gid} cx="40%" cy="34%" r="76%">
                    <stop offset="0" stopColor={p.hi} />
                    <stop offset=".55" stopColor={p.base} />
                    <stop offset="1" stopColor={p.mid} />
                </radialGradient>
            </defs>
            <circle cx="30" cy="30" r="27" fill={p.rim} />
            <circle cx="30" cy="30" r="23" fill={`url(#${gid})`} />
            <circle cx="30" cy="30" r="23" fill="none" stroke={p.rim} strokeWidth="1" opacity=".4" />
            <circle cx="30" cy="30" r="15" fill="none" stroke={p.rim} strokeWidth="1" opacity=".4" />
            {[0, 1, 2, 3, 4, 5].map((j) => {
                const a = (Math.PI * 2 * j) / 6;
                const x = 30 + 19 * Math.cos(a);
                const y = 30 + 19 * Math.sin(a);
                const deg = (a * 180) / Math.PI + 90;
                return <rect key={j} x={(x - 2).toFixed(1)} y={(y - 3).toFixed(1)} width="4" height="6" rx="1"
                             fill={p.rim} opacity=".5"
                             transform={`rotate(${deg.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})`} />;
            })}
        </svg>
    );
}

// ─── Run grouping ─────────────────────────────────────────────────────────────
// Consecutive sorted cards collapse into one run (a run scores only its lowest
// card; the seat header shows the resulting total).
export function computeRuns(cards) {
    if (!Array.isArray(cards) || cards.length === 0) return [];
    const sorted = [...cards].sort((a, b) => a - b);
    const runs = [];
    for (const card of sorted) {
        const last = runs[runs.length - 1];
        if (last && card === last[last.length - 1] + 1) last.push(card);
        else runs.push([card]);
    }
    return runs;
}

// One run = overlapping cards; later (higher) cards sit on top, leaving each
// earlier card's corner numeral visible (demo's −0.625·width overlap).
export function RunGroup({ run, cardWidth = 40 }) {
    return (
        <div style={{ display: 'flex' }}>
            {run.map((card, ci) => (
                <div key={card} role="img" aria-label={String(card)}
                     style={{ width: cardWidth, flex: '0 0 auto',
                              marginLeft: ci === 0 ? 0 : -cardWidth * 0.625 }}>
                    <NumberCard value={card} width={cardWidth} style={{ width: '100%', height: 'auto' }} decorative />
                </div>
            ))}
        </div>
    );
}

// A full hand = all runs, wrapping.
export function PlayerHand({ cards, cardWidth = 40, emptyLabel = '— 暂无手牌 —' }) {
    const runs = computeRuns(cards);
    if (runs.length === 0) {
        return <span style={{ color: '#3f4e4a', fontSize: 13 }}>{emptyLabel}</span>;
    }
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
            {runs.map((run, ri) => <RunGroup key={ri} run={run} cardWidth={cardWidth} />)}
        </div>
    );
}
