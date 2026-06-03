// ─────────────────────────────────────────────────────────────────────────
// Catan · TradeModal — player-to-player + bank/port trading
// ─────────────────────────────────────────────────────────────────────────
// Tabs:
//   "Players"  — compose a give/want offer; opponents respond accept/decline.
//   "Bank"     — convert via best available rate (4:1 default, 3:1 generic
//                port, 2:1 specific-resource port). Rates per resource come
//                from gameState.bankRates[playerId] (defaults to 4:1 each).
//
// All side effects dispatched as sendAction(ACTION, payload).

import React, { useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import {
    overlay, modalBox, primaryBtn, secondaryBtn,
} from './modalStyles.js';
import { useDraggable } from './useDraggable.js';

const DEFAULT_RATES = { WOOD: 4, BRICK: 4, SHEEP: 4, WHEAT: 4, ORE: 4 };

function canAffordResources(resources, cost) {
    return RES_LIST.every(r => (resources?.[r] || 0) >= (cost?.[r] || 0));
}

export default function TradeModal({ gameState, currentPlayerId, sendAction, onClose }) {
    const [tab, setTab] = useState('players');
    const { transform, handleProps, handleStyle } = useDraggable();
    const you = gameState?.players?.find(p => p.id === currentPlayerId);
    if (!you) return null;

    return (
        <div style={overlay} onClick={onClose}>
            <div
                style={{ ...modalBox(you.color), width: 560, maxWidth: '94vw', transform }}
                onClick={e => e.stopPropagation()}
            >
                <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    marginBottom: 12,
                }}>
                    <div {...handleProps} title="拖拽移动" style={{ fontSize: 16, fontWeight: 700, ...handleStyle }}>交易</div>
                    <div style={{ display: 'flex', gap: 4 }}>
                        <TabBtn active={tab === 'players'} onClick={() => setTab('players')}>玩家</TabBtn>
                        <TabBtn active={tab === 'bank'}    onClick={() => setTab('bank')}>银行/港口</TabBtn>
                        <button type="button" onClick={onClose} style={{
                            padding: 0, width: 28, height: 28,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit',
                        }}>×</button>
                    </div>
                </div>

                {tab === 'players'
                    ? <PlayerTradeBody gameState={gameState} you={you} sendAction={sendAction} />
                    : <BankTradeBody    gameState={gameState} you={you} sendAction={sendAction} />}
            </div>
        </div>
    );
}

// ─── Player trade ────────────────────────────────────────────────────────

// Filter a resource bag to only non-zero entries (engine rejects zero-value keys).
function filterBag(bag) {
    return Object.fromEntries(Object.entries(bag).filter(([, n]) => n > 0));
}

function PlayerTradeBody({ gameState, you, sendAction }) {
    // Hooks must run before any early return (Rules of Hooks).
    const [give, setGive] = useState(() => Object.fromEntries(RES_LIST.map(r => [r, 0])));
    const [want, setWant] = useState(() => Object.fromEntries(RES_LIST.map(r => [r, 0])));

    const offer = gameState?.pendingTrade;
    if (offer && offer.proposerId === you.id) {
        return <OfferWaitingView gameState={gameState} you={you} sendAction={sendAction} />;
    }
    // If another player's offer is open and visible to us, show a responder view.
    if (offer && offer.proposerId !== you.id &&
        (!offer.targetIds || offer.targetIds.includes(you.id))) {
        return <ResponderView offer={offer} gameState={gameState} you={you} sendAction={sendAction} />;
    }

    const giveTotal = Object.values(give).reduce((a, b) => a + b, 0);
    const wantTotal = Object.values(want).reduce((a, b) => a + b, 0);
    const affordable = canAffordResources(you.resources, give);
    const ready = giveTotal > 0 && wantTotal > 0 && affordable;

    const inc = (setter, max) => (r) => setter(prev =>
        prev[r] >= (max?.[r] ?? Infinity) ? prev : { ...prev, [r]: prev[r] + 1 }
    );
    const dec = (setter) => (r) => setter(prev =>
        prev[r] <= 0 ? prev : { ...prev, [r]: prev[r] - 1 }
    );

    const submit = () => {
        if (!ready) return;
        sendAction(ACTIONS.PROPOSE_TRADE, { give: filterBag(give), want: filterBag(want) });
    };

    return (
        <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
                <ResourceTrayBlock
                    title="你出"
                    values={give}
                    maxes={you.resources}
                    inc={inc(setGive, you.resources)}
                    dec={dec(setGive)}
                />
                <ResourceTrayBlock
                    title="你要"
                    values={want}
                    inc={inc(setWant, null)}
                    dec={dec(setWant)}
                />
            </div>
            <FooterBar
                left={`方案: ${giveTotal} 换 ${wantTotal}`}
                right={
                    <button type="button" onClick={submit} disabled={!ready} style={primaryBtn(ready)}>
                        发送方案
                    </button>
                }
            />
        </div>
    );
}

function OfferWaitingView({ gameState, you, sendAction }) {
    const offer = gameState.pendingTrade;
    const targets = offer.targetIds
        ? (gameState.players || []).filter(p => offer.targetIds.includes(p.id))
        : (gameState.players || []).filter(p => p.id !== you.id);
    return (
        <div>
            <div style={{
                padding: 12, background: HUD_PALETTE.cream,
                border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 10,
                marginBottom: 14,
            }}>
                <Label>你的方案</Label>
                <OfferLine label="出" hand={offer.give} />
                <OfferLine label="要" hand={offer.want} />
            </div>
            <Label>等待对手回复：{targets.map(p => p.name).join('、')}</Label>
            <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft, marginTop: 6, fontStyle: 'italic' }}>
                对手接受即自动成交
            </div>
            <FooterBar
                left=""
                right={
                    <button type="button" onClick={() => sendAction(ACTIONS.CANCEL_TRADE)} style={secondaryBtn()}>
                        撤销方案
                    </button>
                }
            />
        </div>
    );
}

function ResponderView({ offer, gameState, you, sendAction }) {
    const proposer = gameState.players?.find(p => p.id === offer.proposerId);
    const p = PLAYER_COLORS[proposer?.color] || PLAYER_COLORS.red;
    const canAfford = canAffordResources(you.resources, offer.want);
    return (
        <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                <span style={{ color: p.fill }}>{proposer?.name ?? '?'}</span> 发来交易提议：
            </div>
            <div style={{
                padding: 12, background: HUD_PALETTE.cream,
                border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 10,
                marginBottom: 14,
            }}>
                <OfferLine label="对方出" hand={offer.give} />
                <OfferLine label="换你的" hand={offer.want} />
            </div>
            <FooterBar
                left={!canAfford ? <span style={{ color: HUD_PALETTE.accent }}>资源不足</span> : ''}
                right={
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            type="button"
                            onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'reject' })}
                            style={secondaryBtn()}
                        >拒绝</button>
                        <button
                            type="button"
                            onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'accept' })}
                            disabled={!canAfford}
                            style={primaryBtn(canAfford)}
                        >接受</button>
                    </div>
                }
            />
        </div>
    );
}

function OfferLine({ label, hand }) {
    const items = Object.entries(hand || {}).filter(([, v]) => v > 0);
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
            <span style={{
                fontSize: 11, fontWeight: 700, color: HUD_PALETTE.inkSoft,
                width: 30, letterSpacing: 0.4,
            }}>{label}</span>
            {items.length === 0
                ? <span style={{ fontSize: 12, fontStyle: 'italic', color: HUD_PALETTE.inkSoft }}>无</span>
                : items.map(([r, v]) => (
                    <span key={r} style={{
                        display: 'flex', alignItems: 'center', gap: 3,
                        padding: '2px 6px',
                        background: HUD_PALETTE.paper,
                        border: `1px solid ${HUD_PALETTE.rule}`,
                        borderRadius: 12, fontSize: 11, fontWeight: 700,
                    }}>
                        <svg viewBox="-7 -7 14 14" width="14" height="14">
                            <ResGlyph resource={r} color={RES_COLORS[r]} size={1} />
                        </svg>
                        {v}
                    </span>
                ))}
        </div>
    );
}

// ─── Bank trade ──────────────────────────────────────────────────────────

function BankTradeBody({ gameState, you, sendAction }) {
    // Engine surfaces bankRates on the self player slot via getStateForPlayer.
    const rates = you?.bankRates || DEFAULT_RATES;
    const [giveRes, setGiveRes] = useState(null);
    // Multi-buy: how many of each resource to receive this trade.
    const [want, setWant] = useState(() => Object.fromEntries(RES_LIST.map(r => [r, 0])));

    const rate = giveRes ? rates[giveRes] : null;
    const have = giveRes ? (you.resources?.[giveRes] || 0) : 0;
    // How many cards you can buy = floor(have / rate) — each received card costs
    // `rate` of the give resource (bank rate depends on what you give).
    const maxBuys = rate ? Math.floor(have / rate) : 0;
    const wantTotal = Object.values(want).reduce((a, b) => a + b, 0);
    const giveQty = rate ? rate * wantTotal : 0;
    const canTrade = !!giveRes && wantTotal > 0 && wantTotal <= maxBuys;

    // Changing the give resource resets the want selection (its budget changes).
    const chooseGive = (r) => {
        setGiveRes(r);
        setWant(Object.fromEntries(RES_LIST.map(x => [x, 0])));
    };
    const incWant = (r) => setWant(prev => {
        const total = Object.values(prev).reduce((a, b) => a + b, 0);
        if (total >= maxBuys) return prev;                       // can't afford more
        if ((gameState.bank?.[r] || 0) <= prev[r]) return prev;  // bank is out of stock
        return { ...prev, [r]: prev[r] + 1 };
    });
    const decWant = (r) => setWant(prev => (prev[r] <= 0 ? prev : { ...prev, [r]: prev[r] - 1 }));

    const submit = () => {
        if (!canTrade) return;
        // One bank exchange per received card (the engine trades 1 card per call
        // at the give resource's rate). All succeed: we've capped wantTotal by
        // both affordability and bank stock.
        for (const [r, n] of Object.entries(want)) {
            for (let i = 0; i < n; i++) sendAction(ACTIONS.TRADE_WITH_BANK, { give: giveRes, want: r });
        }
        setGiveRes(null);
        setWant(Object.fromEntries(RES_LIST.map(x => [x, 0])));
    };

    return (
        <div>
            <Label>选择出牌</Label>
            <BankResRow
                values={you.resources || {}}
                rates={rates}
                selected={giveRes}
                onSelect={chooseGive}
            />
            <Label style={{ marginTop: 14 }}>
                选择要换的{giveRes ? `（最多 ${maxBuys} 张，每张 ${rate} 张${RES_LABEL_CH[giveRes]}）` : ''}
            </Label>
            <BankWantRow
                want={want}
                giveRes={giveRes}
                bank={gameState.bank || {}}
                remaining={maxBuys - wantTotal}
                inc={incWant}
                dec={decWant}
            />
            <FooterBar
                left={canTrade
                    ? <>用 <strong>{giveQty} 张 {RES_LABEL_CH[giveRes]}</strong> 换 <strong>{wantTotal} 张牌</strong></>
                    : giveRes
                        ? <>选择要换的资源（可点多次）</>
                        : <>先选择要出的资源</>}
                right={
                    <button type="button" onClick={submit} disabled={!canTrade} style={primaryBtn(canTrade)}>
                        交换
                    </button>
                }
            />
        </div>
    );
}

// Want-side stepper grid: pick how many of each resource to receive, capped by
// affordability (`remaining`) and the bank's stock. The give resource is dimmed.
function BankWantRow({ want, giveRes, bank, remaining, inc, dec }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
            {RES_LIST.map(r => {
                const isGive = r === giveRes;
                const count = want[r] || 0;
                const bankHas = bank[r] || 0;
                const canInc = !isGive && !!giveRes && remaining > 0 && count < bankHas;
                const canDec = count > 0;
                return (
                    <div key={r} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                        padding: '6px 2px', minWidth: 0,
                        background: count > 0 ? HUD_PALETTE.paper : HUD_PALETTE.cream,
                        border: count > 0
                            ? `2px solid ${HUD_PALETTE.ink}`
                            : `1.5px solid ${HUD_PALETTE.rule}`,
                        borderRadius: 10,
                        opacity: isGive ? 0.35 : 1,
                    }}>
                        <svg viewBox="-9 -9 18 18" width="24" height="24">
                            <ResGlyph resource={r} color={RES_COLORS[r]} size={1.3} />
                        </svg>
                        <div style={{ fontSize: 10, fontWeight: 600 }}>{RES_LABEL_CH[r]}</div>
                        <div style={{
                            fontSize: 13, fontWeight: 800, lineHeight: 1,
                            fontVariantNumeric: 'tabular-nums',
                            color: count > 0 ? HUD_PALETTE.ink : HUD_PALETTE.inkSoft,
                        }}>{count}</div>
                        <div style={{ display: 'flex', gap: 3 }}>
                            <button type="button" onClick={() => dec(r)} disabled={!canDec} style={miniBtnTrade}>−</button>
                            <button type="button" onClick={() => inc(r)} disabled={!canInc} style={miniBtnTrade}>+</button>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

function BankResRow({ values, rates, selected, onSelect, disableSame }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
            {RES_LIST.map(r => {
                const dis = disableSame === r;
                const rate = rates?.[r];
                const enough = rates ? values[r] >= rate : true;
                const disabled = dis || (rates && !enough);
                return (
                    <button
                        key={r}
                        type="button"
                        onClick={() => !disabled && onSelect(r)}
                        disabled={disabled}
                        style={{
                            padding: '6px 4px',
                            background: selected === r ? HUD_PALETTE.paper : HUD_PALETTE.cream,
                            border: selected === r
                                ? `2px solid ${HUD_PALETTE.ink}`
                                : `1.5px solid ${HUD_PALETTE.rule}`,
                            borderRadius: 10,
                            fontFamily: 'inherit',
                            cursor: disabled ? 'not-allowed' : 'pointer',
                            opacity: disabled ? 0.4 : 1,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                        }}
                    >
                        <svg viewBox="-9 -9 18 18" width="26" height="26">
                            <ResGlyph resource={r} color={RES_COLORS[r]} size={1.3} />
                        </svg>
                        <div style={{ fontSize: 10, fontWeight: 600 }}>{RES_LABEL_CH[r]}</div>
                        {rates && (
                            <div style={{
                                fontSize: 9, fontWeight: 700,
                                color: rate === 2 ? 'oklch(0.55 0.20 25)'
                                     : rate === 3 ? 'oklch(0.45 0.13 80)'
                                                  : HUD_PALETTE.inkSoft,
                            }}>
                                {rate}:1 ({values[r] || 0})
                            </div>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

// ─── Shared sub-components ───────────────────────────────────────────────

function ResourceTrayBlock({ title, values, maxes, inc, dec }) {
    return (
        <div style={{
            padding: 10,
            background: HUD_PALETTE.cream,
            border: `1.5px solid ${HUD_PALETTE.rule}`,
            borderRadius: 10,
            minWidth: 0,
        }}>
            <Label>{title}</Label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
                {RES_LIST.map(r => {
                    const have = maxes ? (maxes[r] || 0) : null;
                    const sel = values[r];
                    return (
                        <div key={r} style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                            padding: 4,
                            background: HUD_PALETTE.paper,
                            border: `1px solid ${HUD_PALETTE.rule}`,
                            borderRadius: 8,
                            opacity: maxes && have === 0 ? 0.4 : 1,
                        }}>
                            <svg viewBox="-9 -9 18 18" width="22" height="22">
                                <ResGlyph resource={r} color={RES_COLORS[r]} size={1.3} />
                            </svg>
                            <div style={{ fontSize: 11, fontWeight: 700, color: HUD_PALETTE.ink }}>
                                {sel}{maxes ? ` / ${have}` : ''}
                            </div>
                            <div style={{ display: 'flex', gap: 2 }}>
                                <button type="button" onClick={() => dec(r)} disabled={sel === 0} style={miniBtnTrade}>−</button>
                                <button type="button" onClick={() => inc(r)} disabled={maxes && sel >= have} style={miniBtnTrade}>+</button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function TabBtn({ active, onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            style={{
                padding: '6px 12px',
                fontFamily: 'inherit', fontSize: 11, fontWeight: 700,
                letterSpacing: 0.5, textTransform: 'uppercase',
                border: `1.5px solid ${HUD_PALETTE.rule}`,
                background: active ? HUD_PALETTE.ink   : HUD_PALETTE.cream,
                color:      active ? HUD_PALETTE.cream : HUD_PALETTE.ink,
                borderRadius: 6, cursor: 'pointer',
            }}
        >
            {children}
        </button>
    );
}

function Label({ children, style }) {
    return (
        <div style={{
            fontSize: 11, fontWeight: 700, color: HUD_PALETTE.inkSoft,
            textTransform: 'uppercase', letterSpacing: 0.5,
            marginBottom: 6, ...style,
        }}>
            {children}
        </div>
    );
}

function FooterBar({ left, right }) {
    return (
        <div style={{
            marginTop: 14, padding: '10px 12px',
            background: HUD_PALETTE.cream,
            border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 8,
            fontSize: 12, color: HUD_PALETTE.inkSoft,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
            <span>{left}</span>
            {right}
        </div>
    );
}

const miniBtnTrade = {
    width: 18, height: 18,
    border: `1px solid ${HUD_PALETTE.rule}`,
    background: HUD_PALETTE.cream,
    borderRadius: 3,
    fontSize: 10, fontWeight: 700,
    cursor: 'pointer',
    fontFamily: 'inherit',
};
