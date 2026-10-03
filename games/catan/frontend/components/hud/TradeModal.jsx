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

import React, { useEffect, useRef, useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import {
    modalBox, primaryBtn, secondaryBtn,
} from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { useDraggable } from './useDraggable.js';

const DEFAULT_RATES = { WOOD: 4, BRICK: 4, SHEEP: 4, WHEAT: 4, ORE: 4 };

function canAffordResources(resources, cost) {
    return RES_LIST.every(r => (resources?.[r] || 0) >= (cost?.[r] || 0));
}

export default function TradeModal({ gameState, currentPlayerId, sendAction, onClose, actionsBlocked = false, busy = false, error, onClearError }) {
    const [tab, setTab] = useState('players');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    const you = gameState?.players?.find(p => p.id === currentPlayerId);
    if (!you) return null;

    return (
        <CatanModal title="交易" onClose={onClose} busy={busy} error={error} onClearError={onClearError} returnFocusSelector={'[data-action="trade"]'} dismissOnBackdrop className="catan-action-overlay">
            <div
                ref={boxRef}
                className="catan-trade-modal"
                style={{ ...modalBox(you.color), padding: 12, width: 640, maxWidth: 'calc(100vw - 16px)', transform }}
                onClick={e => e.stopPropagation()}
            >
                <div style={{
                    display: 'flex', flexWrap: 'wrap', gap: 8,
                    justifyContent: 'space-between', alignItems: 'center',
                    marginBottom: 8,
                }}>
                    <div {...handleProps} data-dialog-title tabIndex={-1} title="拖拽移动" style={{ fontSize: 16, fontWeight: 700, ...handleStyle }}>交易</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        <TabBtn active={tab === 'players'} onClick={() => setTab('players')}>玩家</TabBtn>
                        <TabBtn active={tab === 'bank'}    onClick={() => setTab('bank')}>银行/港口</TabBtn>
                        <button type="button" onClick={onClose} disabled={busy} aria-label="关闭交易面板" style={{
                            padding: 0, width: 44, height: 44,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit',
                        }}>×</button>
                    </div>
                </div>

                {(actionsBlocked || busy) && <div role="status" style={{ fontSize: 12, marginBottom: 8 }}>{busy ? '等待服务器确认…' : '等待所有玩家完成金矿领取。'}</div>}
                <PanelError error={error} />
                <fieldset disabled={actionsBlocked || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                {tab === 'players'
                    ? <PlayerTradeBody gameState={gameState} you={you} sendAction={sendAction} />
                    : <BankTradeBody    gameState={gameState} you={you} sendAction={sendAction} />}
                </fieldset>
            </div>
        </CatanModal>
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
    // Once my own offer resolves (sealed or cancelled), wipe the compose trays so
    // the form doesn't reopen pre-filled with the previous trade's combination.
    const myOfferOpen = !!(offer && offer.proposerId === you.id);
    const prevMyOfferRef = useRef(myOfferOpen);
    useEffect(() => {
        if (prevMyOfferRef.current && !myOfferOpen) {
            setGive(Object.fromEntries(RES_LIST.map(r => [r, 0])));
            setWant(Object.fromEntries(RES_LIST.map(r => [r, 0])));
        }
        prevMyOfferRef.current = myOfferOpen;
    }, [myOfferOpen]);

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
            <div className="catan-trade-sections">
                <ResourceTrayBlock
                    title="你出"
                    values={give}
                    maxes={you.resources}
                    onAdd={inc(setGive, you.resources)}
                    onRemove={dec(setGive)}
                />
                <ResourceTrayBlock
                    title="你要"
                    values={want}
                    onAdd={inc(setWant, null)}
                    onRemove={dec(setWant)}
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
    const responses = offer.responses || {};
    const targets = offer.targetIds
        ? (gameState.players || []).filter(p => offer.targetIds.includes(p.id))
        : (gameState.players || []).filter(p => p.id !== you.id);
    const anyAccepted = targets.some(p => responses[p.id] === 'accept');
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
            <Label>对手回复（点「成交」与接受者完成交易）</Label>
            <TradeStatusList gameState={gameState} offer={offer} confirmable sendAction={sendAction} />
            {!anyAccepted && (
                <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft, marginTop: 8, fontStyle: 'italic' }}>
                    等待对手接受……
                </div>
            )}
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

// Live status list for an offer — shown to EVERYONE who can see the offer so
// every player knows who has accepted/rejected. `confirmable` (proposer only)
// adds a 成交 button beside each accepter; `excludeId` drops one row (a responder
// hides their own row, which they drive via the accept/reject buttons instead).
function TradeStatusList({ gameState, offer, confirmable = false, excludeId = null, sendAction, title }) {
    const responses = offer.responses || {};
    const rows = (offer.targetIds
        ? (gameState.players || []).filter(p => offer.targetIds.includes(p.id))
        : (gameState.players || []).filter(p => p.id !== offer.proposerId)
    ).filter(p => p.id !== excludeId);
    if (rows.length === 0) return null;
    return (
        <div>
            {title && <Label style={{ marginTop: 10 }}>{title}</Label>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                {rows.map(p => (
                    <ResponderStatusRow
                        key={p.id}
                        player={p}
                        status={responses[p.id]}
                        onConfirm={confirmable
                            ? () => sendAction(ACTIONS.CONFIRM_TRADE, { partnerId: p.id })
                            : null}
                    />
                ))}
            </div>
        </div>
    );
}

// One opponent row: name + live status badge. A 成交 button appears only when
// `onConfirm` is supplied (proposer view) and that opponent has accepted.
function ResponderStatusRow({ player, status, onConfirm }) {
    const pc = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    const badge = status === 'accept'
        ? { text: '✓ 接受', color: 'oklch(0.52 0.17 150)' }
        : status === 'reject'
            ? { text: '✗ 拒绝', color: HUD_PALETTE.accent }
            : status === 'reconsider'
                ? { text: '🤔 再想想', color: 'oklch(0.62 0.16 65)' }   // decided once, now reconsidering
                : { text: '⏳ 等待', color: HUD_PALETTE.inkSoft };       // never responded
    return (
        <div style={{
            display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8,
            alignItems: 'center',
            padding: '6px 10px',
            background: HUD_PALETTE.cream,
            border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 8,
        }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{
                    width: 10, height: 10, flexShrink: 0, borderRadius: '50%',
                    background: pc.fill, border: `1px solid ${pc.ink}`,
                }} />
                <span className="catan-trade-player-name" title={player.name} tabIndex={0}
                    aria-label={`玩家名称：${player.name}，可横向滚动`}>{player.name}</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: badge.color, whiteSpace: 'nowrap' }}>{badge.text}</span>
                {!!onConfirm && status === 'accept' && (
                    <button type="button" onClick={onConfirm} style={primaryBtn(true)}>成交</button>
                )}
            </span>
        </div>
    );
}

function ResponderView({ offer, gameState, you, sendAction }) {
    const proposer = gameState.players?.find(p => p.id === offer.proposerId);
    const p = PLAYER_COLORS[proposer?.color] || PLAYER_COLORS.red;
    const canAfford = canAffordResources(you.resources, offer.want);
    const myResp = offer.responses?.[you.id];   // 'accept' | 'reject' | 'reconsider' | undefined
    const decided = myResp === 'accept' || myResp === 'reject';
    // Highlight the current stance; clicking the other button changes your mind
    // (re-sends RESPOND_TRADE). The deal only happens when the proposer confirms.
    const acceptStyle = myResp === 'accept'
        ? primaryBtn(canAfford)
        : { ...secondaryBtn(), opacity: canAfford ? 1 : 0.5 };
    const rejectStyle = myResp === 'reject'
        ? { ...primaryBtn(true), background: HUD_PALETTE.accent }
        : secondaryBtn();
    const hint = myResp === 'accept'
        ? '已接受 — 等待对方点「成交」，可改主意或关闭'
        : myResp === 'reject'
            ? '已拒绝 — 可改主意或关闭此窗'
            : myResp === 'reconsider'
                ? '考虑中 — 想好了再选择接受或拒绝'
                : !canAfford ? <span style={{ color: HUD_PALETTE.accent }}>资源不足</span> : '';
    return (
        <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                <span className="catan-trade-player-name" style={{ color: p.ink }} title={proposer?.name} tabIndex={0}
                    aria-label={`提议者：${proposer?.name ?? '?'}，可横向滚动`}>{proposer?.name ?? '?'}</span>
                <span>发来交易提议：</span>
            </div>
            <div style={{
                padding: 12, background: HUD_PALETTE.cream,
                border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 10,
                marginBottom: 14,
            }}>
                <OfferLine label="对方出" hand={offer.give} />
                <OfferLine label="换你的" hand={offer.want} />
            </div>
            {/* Everyone sees how all opponents (including yourself) have responded. */}
            <TradeStatusList gameState={gameState} offer={offer} title="各玩家回应" />
            <FooterBar
                left={hint}
                right={
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {decided && (
                            <button
                                type="button"
                                onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'reconsider' })}
                                style={secondaryBtn()}
                                title="撤回我的接受/拒绝，回到考虑中"
                            >我再想想</button>
                        )}
                        <button
                            type="button"
                            onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'reject' })}
                            style={rejectStyle}
                        >拒绝</button>
                        <button
                            type="button"
                            onClick={() => canAfford && sendAction(ACTIONS.RESPOND_TRADE, { response: 'accept' })}
                            disabled={!canAfford}
                            style={acceptStyle}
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
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '4px 0' }}>
            <span style={{
                fontSize: 11, fontWeight: 700, color: HUD_PALETTE.inkSoft,
                flex: '0 0 3em', whiteSpace: 'nowrap', letterSpacing: 0.4,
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

    // One trade at a time: while a player-trade offer is open the bank is locked
    // (the engine enforces this — surface it here so it isn't a surprise click).
    // Placed after the hooks above to respect the Rules of Hooks.
    if (gameState.pendingTrade) {
        return (
            <div style={{ padding: 18, textAlign: 'center', color: HUD_PALETTE.inkSoft, fontSize: 13, lineHeight: 1.6 }}>
                有一笔玩家交易正在进行中。<br />
                请先在「玩家」标签完成或撤销，再使用银行/港口。
            </div>
        );
    }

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
        // Hidden Bank: stock can be a number (exact), null (full mode "some,
        // hidden"), 0 (verifiably empty), or { available, bucket, label }
        // (range mode). Disable adding only when we can prove the bank is at
        // or below the current pick count; otherwise let it through and let
        // the engine validate on submit.
        const stock = gameState.bank?.[r];
        if (stock === null) return { ...prev, [r]: prev[r] + 1 };
        if (typeof stock === 'object') {
            if (!stock.available) return prev;
            return { ...prev, [r]: prev[r] + 1 };
        }
        if ((stock || 0) <= prev[r]) return prev;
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
            <div className="catan-trade-sections">
                <div>
                    <Label>你出</Label>
                    <BankResRow
                        values={you.resources || {}}
                        rates={rates}
                        selected={giveRes}
                        onSelect={chooseGive}
                    />
                </div>
                <div>
                    <Label>你要{giveRes ? ` · ${rate}:1 · 最多 ${maxBuys} 张` : ''}</Label>
                    <BankWantRow
                        want={want}
                        giveRes={giveRes}
                        bank={gameState.bank || {}}
                        remaining={maxBuys - wantTotal}
                        onAdd={incWant}
                    />
                    <SelectedResourceCards values={want} onRemove={decWant} context="要换的资源" />
                </div>
            </div>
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

// Each card adds one resource, capped by affordability and the bank's stock.
function BankWantRow({ want, giveRes, bank, remaining, onAdd }) {
    return (
        <div className="catan-trade-bank-want" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {RES_LIST.map(r => {
                const isGive = r === giveRes;
                const count = want[r] || 0;
                // Stock shapes (see incWant): number | null | 0 | {available,bucket,label}.
                // Treat null and `{available:true}` as unlimited when adding cards.
                const stock = bank[r];
                let bankHas;
                if (stock === null) bankHas = Infinity;
                else if (typeof stock === 'object') bankHas = stock.available ? Infinity : 0;
                else bankHas = stock || 0;
                const canInc = !isGive && !!giveRes && remaining > 0 && count < bankHas;
                return (
                    <button key={r} type="button" className="catan-trade-bank-want-tile"
                        aria-label={`添加${RES_LABEL_CH[r]}到要换的资源`}
                        title={`添加一张${RES_LABEL_CH[r]}`}
                        onClick={() => onAdd(r)} disabled={!canInc} style={{
                        display: 'flex', alignItems: 'center',
                        justifyContent: 'center', padding: 4,
                        background: 'transparent', border: 0, borderRadius: 6,
                        fontFamily: 'inherit', cursor: canInc ? 'pointer' : 'not-allowed',
                        opacity: canInc ? 1 : 0.4,
                    }}>
                        <div style={{ width: 32, height: 43 }}><ResourceCardFace resource={r} showLabel={false} /></div>
                    </button>
                );
            })}
        </div>
    );
}

function BankResRow({ values, rates, selected, onSelect, disableSame }) {
    return (
        <div className="catan-trade-bank-give" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {RES_LIST.map(r => {
                const dis = disableSame === r;
                const rate = rates?.[r];
                const enough = rates ? values[r] >= rate : true;
                const disabled = dis || (rates && !enough);
                return (
                    <button
                        key={r}
                        className="catan-trade-bank-give-tile"
                        type="button"
                        aria-label={`选择${RES_LABEL_CH[r]}作为出牌资源`}
                        aria-description={`手牌 ${values[r] || 0} 张，汇率 ${rate}:1`}
                        title={`${RES_LABEL_CH[r]} · 手牌 ${values[r] || 0} 张 · ${rate}:1`}
                        onClick={() => !disabled && onSelect(r)}
                        disabled={disabled}
                        style={{
                            position: 'relative', padding: '4px 2px',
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
                        <div style={{ position: 'relative', width: 32, height: 43 }}>
                            <ResourceCardFace resource={r} showLabel={false} />
                            <span className="catan-trade-card-count" style={{ background: HUD_PALETTE.ink, color: HUD_PALETTE.cream }}>{values[r] || 0}</span>
                        </div>
                        {rates && (
                            <div style={{
                                fontSize: 9, fontWeight: 700,
                                color: rate === 2 ? 'oklch(0.55 0.20 25)'
                                     : rate === 3 ? 'oklch(0.45 0.13 80)'
                                                  : HUD_PALETTE.inkSoft,
                            }}>
                                {rate}:1
                            </div>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

// ─── Shared sub-components ───────────────────────────────────────────────

export function ResourceTrayBlock({ title, values, maxes, onAdd, onRemove, disableAdd = false }) {
    return (
        <div style={{ minWidth: 0 }}>
            <Label>{title}</Label>
            <div className="catan-trade-tray-grid" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
                {RES_LIST.map(r => {
                    const have = maxes ? (maxes[r] || 0) : null;
                    const sel = values[r];
                    const disabled = disableAdd || (maxes && sel >= have);
                    return (
                        <button key={r} type="button" className="catan-trade-resource-tile"
                            aria-label={`添加${RES_LABEL_CH[r]}到${title}`}
                            aria-description={maxes ? `剩余 ${have - sel} 张` : '点击添加一张'}
                            title={`${RES_LABEL_CH[r]} · 点击添加${maxes ? ` · 剩余 ${have - sel} 张` : ''}`}
                            onClick={() => onAdd(r)} disabled={disabled} style={{
                            position: 'relative', display: 'flex', alignItems: 'center',
                            justifyContent: 'center', padding: 4,
                            background: 'transparent', border: 0, borderRadius: 6,
                            fontFamily: 'inherit', cursor: disabled ? 'not-allowed' : 'pointer',
                            opacity: disabled ? 0.4 : 1,
                        }}>
                            <div style={{ position: 'relative', width: 32, height: 43 }}>
                                <ResourceCardFace resource={r} showLabel={false} />
                                {maxes && <span className="catan-trade-card-count" style={{ background: HUD_PALETTE.paperDeep, color: HUD_PALETTE.ink }}>{have - sel}</span>}
                            </div>
                        </button>
                    );
                })}
            </div>
            <SelectedResourceCards values={values} onRemove={onRemove} context={title} />
        </div>
    );
}

export function SelectedResourceCards({ values, onRemove, context }) {
    const cards = RES_LIST.filter(r => values[r] > 0);
    return (
        <div className="catan-trade-selected" role="group" aria-label={`${context}已选资源`} style={{
            display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6,
            minHeight: 54, padding: 4, background: HUD_PALETTE.cream,
            border: `1px dashed ${HUD_PALETTE.rule}`, borderRadius: 7,
        }}>
            {cards.map(r => (
                <button key={r} type="button" className="catan-trade-selected-card"
                    aria-label={`从${context}移除${RES_LABEL_CH[r]}`}
                    aria-description={`已选 ${values[r]} 张，点击移除一张`}
                    title={`${RES_LABEL_CH[r]} · 已选 ${values[r]} 张 · 点击移除一张`}
                    onClick={() => onRemove(r)} style={{
                        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: 2, background: 'transparent', border: 0, borderRadius: 6,
                        fontFamily: 'inherit', fontSize: 10, fontWeight: 700, cursor: 'pointer',
                    }}>
                    <div style={{ position: 'relative', width: 30, height: 40 }}>
                        <ResourceCardFace resource={r} showLabel={false} />
                        <span className="catan-trade-card-count" style={{ background: HUD_PALETTE.ink, color: HUD_PALETTE.cream }}>{values[r]}</span>
                    </div>
                </button>
            ))}
        </div>
    );
}

function TabBtn({ active, onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            style={{
                padding: '6px 12px', minHeight: 44,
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
            marginTop: 8,
            fontSize: 12, color: HUD_PALETTE.inkSoft,
            display: 'flex', flexWrap: 'wrap', gap: 8,
            justifyContent: 'space-between', alignItems: 'center',
        }}>
            <span>{left}</span>
            {right}
        </div>
    );
}
