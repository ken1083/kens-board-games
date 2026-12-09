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
import { Trans } from 'react-i18next';
import { useCopy } from '@/i18n/useCopy.js';
import { useHorizontalOverflow } from './useHorizontalOverflow.js';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, resourceName } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';
import { ACTIONS } from '../../../shared/constants.js';
import {
    modalBox, primaryBtn, secondaryBtn,
} from './modalStyles.js';
import CatanModal, { PanelError } from './CatanModal.jsx';
import { useDraggable } from '@hooks/useDraggable.js';

const DEFAULT_RATES = { WOOD: 4, BRICK: 4, SHEEP: 4, WHEAT: 4, ORE: 4 };
// The game has 19 cards of each resource, so nobody can ever pay more than that.
const MAX_WANT = Object.fromEntries(RES_LIST.map(r => [r, 19]));

function canAffordResources(resources, cost) {
    return RES_LIST.every(r => (resources?.[r] || 0) >= (cost?.[r] || 0));
}

export default function TradeModal({ gameState, currentPlayerId, sendAction, onClose, actionsBlocked = false, busy = false, error, onClearError }) {
    const t = useCopy('catan');
    const [tab, setTab] = useState('players');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    const you = gameState?.players?.find(p => p.id === currentPlayerId);
    if (!you) return null;

    return (
        <CatanModal title={t('trade.title')} onClose={onClose} busy={busy} error={error} onClearError={onClearError} returnFocusSelector={'[data-action="trade"]'} dismissOnBackdrop className="catan-action-overlay">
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
                    <div {...handleProps} data-dialog-title tabIndex={-1} title={t('common:roomPanel.drag')} style={{ fontSize: 16, fontWeight: 700, ...handleStyle }}>{t('trade.title')}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        <TabBtn active={tab === 'players'} onClick={() => setTab('players')}>{t('trade.players')}</TabBtn>
                        <TabBtn active={tab === 'bank'}    onClick={() => setTab('bank')}>{t('trade.bank')}</TabBtn>
                        <button type="button" onClick={onClose} disabled={busy} aria-label={t('trade.close')} style={{
                            padding: 0, width: 44, height: 44,
                            background: 'transparent', color: HUD_PALETTE.inkSoft,
                            border: 'none', borderRadius: 6,
                            fontSize: 18, fontWeight: 600, cursor: 'pointer',
                            fontFamily: 'inherit',
                        }}>×</button>
                    </div>
                </div>

                {(actionsBlocked || busy) && <div role="status" style={{ fontSize: 12, marginBottom: 8 }}>{busy ? t('panel.waitingServer') : t('trade.waitingGold')}</div>}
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
    const t = useCopy('catan');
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
                    title={t('trade.give')}
                    context={t('trade.giveContext')}
                    values={give}
                    maxes={you.resources}
                    onAdd={inc(setGive, you.resources)}
                    onRemove={dec(setGive)}
                />
                <ResourceTrayBlock
                    title={t('trade.want')}
                    context={t('trade.wantContext')}
                    values={want}
                    cap={MAX_WANT}
                    onAdd={inc(setWant, MAX_WANT)}
                    onRemove={dec(setWant)}
                />
            </div>
            <FooterBar
                left={t('trade.summary', { give: giveTotal, want: wantTotal })}
                right={
                    <button type="button" onClick={submit} disabled={!ready} style={primaryBtn(ready)}>
                        {t('trade.send')}
                    </button>
                }
            />
        </div>
    );
}

function OfferWaitingView({ gameState, you, sendAction }) {
    const t = useCopy('catan');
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
                <Label>{t('trade.yourOffer')}</Label>
                <OfferLine label={t('trade.offerGive')} hand={offer.give} />
                <OfferLine label={t('trade.offerWant')} hand={offer.want} />
            </div>
            <Label>{t('trade.replies')}</Label>
            <TradeStatusList gameState={gameState} offer={offer} confirmable sendAction={sendAction} />
            {!anyAccepted && (
                <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft, marginTop: 8, fontStyle: 'italic' }}>
                    {t('trade.waitingAccept')}
                </div>
            )}
            <FooterBar
                left=""
                right={
                    <button type="button" onClick={() => sendAction(ACTIONS.CANCEL_TRADE)} style={secondaryBtn()}>
                        {t('trade.cancelOffer')}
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
    const t = useCopy('catan');
    const pc = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    const badge = status === 'accept'
        ? { text: t('trade.statusAccept'), color: 'oklch(0.52 0.17 150)' }
        : status === 'reject'
            ? { text: t('trade.statusReject'), color: HUD_PALETTE.accent }
            : status === 'reconsider'
                ? { text: t('trade.statusReconsider'), color: 'oklch(0.62 0.16 65)' }   // decided once, now reconsidering
                : { text: t('trade.statusWaiting'), color: HUD_PALETTE.inkSoft };       // never responded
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
                <TradePlayerName name={player.name} label={t('trade.playerNameAria', { name: player.name })} />
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: badge.color, whiteSpace: 'nowrap' }}>{badge.text}</span>
                {!!onConfirm && status === 'accept' && (
                    <button type="button" onClick={onConfirm} style={primaryBtn(true)}
                        aria-label={t('trade.confirmAria', { name: player.name })}>{t('trade.confirm')}</button>
                )}
            </span>
        </div>
    );
}

// A long name scrolls inside its box; only then is it a keyboard stop described as scrollable.
function TradePlayerName({ name, label, style }) {
    const t = useCopy('catan');
    const [ref, overflow] = useHorizontalOverflow();
    return (
        <span ref={ref} className="catan-trade-player-name" role="group" style={style} title={name}
            tabIndex={overflow ? 0 : undefined}
            aria-label={overflow ? t('stats.scrollRegion', { title: label }) : label}>{name}</span>
    );
}

function ResponderView({ offer, gameState, you, sendAction }) {
    const t = useCopy('catan');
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
        ? t('trade.hintAccepted')
        : myResp === 'reject'
            ? t('trade.hintRejected')
            : myResp === 'reconsider'
                ? t('trade.hintReconsider')
                : !canAfford ? <span style={{ color: HUD_PALETTE.accent }}>{t('trade.cantAfford')}</span> : '';
    return (
        <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                <TradePlayerName name={proposer?.name ?? '?'} style={{ color: p.ink }}
                    label={t('trade.proposerAria', { name: proposer?.name ?? '?' })} />
                <span>{t('trade.proposed')}</span>
            </div>
            <div style={{
                padding: 12, background: HUD_PALETTE.cream,
                border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 10,
                marginBottom: 14,
            }}>
                <OfferLine label={t('trade.theyGive')} hand={offer.give} />
                <OfferLine label={t('trade.forYours')} hand={offer.want} />
            </div>
            {/* Everyone sees how all opponents (including yourself) have responded. */}
            <TradeStatusList gameState={gameState} offer={offer} title={t('trade.responses')} />
            <FooterBar
                left={<span role="status">{hint}</span>}
                right={
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {decided && (
                            <button
                                type="button"
                                onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'reconsider' })}
                                style={secondaryBtn()}
                                title={t('trade.reconsiderTitle')}
                            >{t('trade.reconsider')}</button>
                        )}
                        <button
                            type="button"
                            onClick={() => sendAction(ACTIONS.RESPOND_TRADE, { response: 'reject' })}
                            style={rejectStyle}
                        >{t('trade.reject')}</button>
                        <button
                            type="button"
                            onClick={() => canAfford && sendAction(ACTIONS.RESPOND_TRADE, { response: 'accept' })}
                            disabled={!canAfford}
                            style={acceptStyle}
                        >{t('trade.accept')}</button>
                    </div>
                }
            />
        </div>
    );
}

// The server rejects offers with an empty side, so both lines always list cards.
function OfferLine({ label, hand }) {
    const t = useCopy('catan');
    const items = Object.entries(hand || {}).filter(([, v]) => v > 0);
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '4px 0' }}>
            <span style={{
                fontSize: 11, fontWeight: 700, color: HUD_PALETTE.inkSoft,
                flex: '0 0 3em', whiteSpace: 'nowrap', letterSpacing: 0.4,
            }}>{label}</span>
            {items.map(([r, v]) => (
                    <span key={r} role="img" aria-label={t('dock.resourceCount', { resource: resourceName(t, r), count: v })} style={{
                        display: 'flex', alignItems: 'center', gap: 3,
                        padding: '2px 6px',
                        background: HUD_PALETTE.paper,
                        border: `1px solid ${HUD_PALETTE.rule}`,
                        borderRadius: 12, fontSize: 11, fontWeight: 700,
                    }}>
                        <svg viewBox="-7 -7 14 14" width="14" height="14" aria-hidden="true">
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
    const t = useCopy('catan');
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
                {t('trade.playerTradeOpen')}<br />
                {t('trade.playerTradeOpenHint')}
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
    // Only a provably empty bank (0 or an unavailable range) blocks every exchange.
    const bankEmpty = RES_LIST.every(r => {
        const stock = gameState.bank?.[r];
        return stock === 0 || (stock && typeof stock === 'object' && !stock.available);
    });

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
                    <Label>{t('trade.give')}</Label>
                    <BankResRow
                        values={you.resources || {}}
                        rates={rates}
                        selected={giveRes}
                        onSelect={chooseGive}
                    />
                </div>
                <div>
                    <Label>{giveRes && !bankEmpty ? t('trade.wantLimit', { rate, max: maxBuys }) : t('trade.want')}</Label>
                    <BankWantRow
                        want={want}
                        giveRes={giveRes}
                        bank={gameState.bank || {}}
                        remaining={maxBuys - wantTotal}
                        onAdd={incWant}
                    />
                    <SelectedResourceCards values={want} onRemove={decWant} context={t('trade.wantContext')} />
                </div>
            </div>
            <FooterBar
                left={bankEmpty ? t('trade.bankEmpty') : canTrade
                    ? <Trans ns="catan" t={t} i18nKey="trade.bankSummary" components={{ b: <strong /> }}
                        values={{ give: giveQty, resource: resourceName(t, giveRes), count: wantTotal }} count={wantTotal} />
                    : t(giveRes ? 'trade.chooseWant' : 'trade.chooseGive')}
                right={
                    <button type="button" onClick={submit} disabled={!canTrade} style={primaryBtn(canTrade)}>
                        {t('trade.exchange')}
                    </button>
                }
            />
        </div>
    );
}

// Each card adds one resource, capped by affordability and the bank's stock.
function BankWantRow({ want, giveRes, bank, remaining, onAdd }) {
    const t = useCopy('catan');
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
                        aria-label={t('trade.addWantAria', { resource: resourceName(t, r) })}
                        title={t('trade.addWantTitle', { resource: resourceName(t, r) })}
                        onClick={() => onAdd(r)} disabled={!canInc} style={{
                        display: 'flex', alignItems: 'center',
                        justifyContent: 'center', padding: 4,
                        background: 'transparent', border: 0, borderRadius: 6,
                        fontFamily: 'inherit', cursor: canInc ? 'pointer' : 'not-allowed',
                        opacity: canInc ? 1 : 0.4,
                    }}>
                        <div style={{ width: 32, height: 43 }}><ResourceCardFace resource={r} /></div>
                    </button>
                );
            })}
        </div>
    );
}

function BankResRow({ values, rates, selected, onSelect, disableSame }) {
    const t = useCopy('catan');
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
                        aria-label={t('trade.giveAria', { resource: resourceName(t, r) })}
                        aria-description={t('trade.giveDescription', { count: values[r] || 0, rate })}
                        title={t('trade.giveTitle', { resource: resourceName(t, r), count: values[r] || 0, rate })}
                        onClick={() => !disabled && onSelect(r)}
                        disabled={disabled}
                        aria-pressed={selected === r}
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
                            <ResourceCardFace resource={r} />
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

export function ResourceTrayBlock({ title, context = title, values, maxes, cap, onAdd, onRemove, disableAdd = false }) {
    const t = useCopy('catan');
    return (
        <div style={{ minWidth: 0 }}>
            <Label>{title}</Label>
            <div className="catan-trade-tray-grid" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
                {RES_LIST.map(r => {
                    const have = maxes ? (maxes[r] || 0) : null;
                    const sel = values[r];
                    const capped = cap && sel >= cap[r];
                    const disabled = disableAdd || (maxes && sel >= have) || capped;
                    return (
                        <button key={r} type="button" className="catan-trade-resource-tile"
                            aria-label={t('trade.trayAddAria', { resource: resourceName(t, r), target: context })}
                            aria-description={capped ? t('trade.trayMax', { max: cap[r] }) : maxes ? t('trade.trayLeft', { count: have - sel }) : t('trade.trayClickAdd')}
                            title={capped ? t('trade.trayTitleMax', { resource: resourceName(t, r), max: cap[r] })
                                : maxes ? t('trade.trayTitleLeft', { resource: resourceName(t, r), count: have - sel }) : t('trade.trayTitle', { resource: resourceName(t, r) })}
                            onClick={() => onAdd(r)} disabled={disabled} style={{
                            position: 'relative', display: 'flex', alignItems: 'center',
                            justifyContent: 'center', padding: 4,
                            background: 'transparent', border: 0, borderRadius: 6,
                            fontFamily: 'inherit', cursor: disabled ? 'not-allowed' : 'pointer',
                            opacity: disabled ? 0.4 : 1,
                        }}>
                            <div style={{ position: 'relative', width: 32, height: 43 }}>
                                <ResourceCardFace resource={r} />
                                {maxes && <span className="catan-trade-card-count" style={{ background: HUD_PALETTE.paperDeep, color: HUD_PALETTE.ink }}>{have - sel}</span>}
                            </div>
                        </button>
                    );
                })}
            </div>
            <SelectedResourceCards values={values} onRemove={onRemove} context={context} />
        </div>
    );
}

export function SelectedResourceCards({ values, onRemove, context }) {
    const t = useCopy('catan');
    const cards = RES_LIST.filter(r => values[r] > 0);
    return (
        <div className="catan-trade-selected" role="group" aria-label={t('trade.selectedGroup', { context })} style={{
            display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6,
            minHeight: 54, padding: 4, background: HUD_PALETTE.cream,
            border: `1px dashed ${HUD_PALETTE.rule}`, borderRadius: 7,
        }}>
            {cards.map(r => (
                <button key={r} type="button" className="catan-trade-selected-card"
                    aria-label={t('trade.removeAria', { resource: resourceName(t, r), context })}
                    aria-description={t('trade.removeDescription', { count: values[r] })}
                    title={t('trade.removeTitle', { resource: resourceName(t, r), count: values[r] })}
                    onClick={() => onRemove(r)} style={{
                        position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: 2, background: 'transparent', border: 0, borderRadius: 6,
                        fontFamily: 'inherit', fontSize: 10, fontWeight: 700, cursor: 'pointer',
                    }}>
                    <div style={{ position: 'relative', width: 30, height: 40 }}>
                        <ResourceCardFace resource={r} />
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
            aria-pressed={active}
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
