import { Fragment } from 'react';
import { InlineGlyph } from '../components/game/InlineGlyph.jsx';
import { readCatanRecord } from '../../../../games/catan/shared/feedback.js';
import { DevCardGlyph, GoldBarsGlyph } from '../../../../games/catan/frontend/components/RecordGlyphs.jsx';

// Leading glyph per record (the legacy text's first token), coloured by the acting player when known.
const LEAD = {
    // Fog lifts when a player's road reaches it, so fog records lead with that player's road.
    road: ['setupRoad', 'roadBuilt', 'freeRoadsStopped', 'longestRoad', 'longestRoadLost', 'freeRoadsForfeited', 'fogGold', 'fogRevealed', 'fogReward', 'fogNoStock'],
    settlement: ['setupSettlement', 'settlementBuilt'],
    city: ['cityBuilt'],
    knight: ['largestArmy'],
    dice: ['setupDone', 'turnStarted', 'rolled'],
    bank: ['bankTrade'],
    trade: ['tradeProposed', 'tradeDone', 'tradeWithdrawn'],
    robber: ['blocked', 'robberDiscard', 'robber', 'discarded', 'robberMoved', 'robberMoveStarted', 'robberStuck', 'stole', 'youStole', 'stolenFromYou'],
    vp: ['won'],
    // Catan-specific icons (not InlineGlyph tokens)
    gold: ['goldProduced', 'goldTaken', 'goldCapped', 'goldForfeitEmpty', 'goldCancelled'],
    devBack: ['devBought'],
    KNIGHT: ['knightPlayed'],
    ROAD_BUILDING: ['roadBuildingPlayed', 'roadBuildingNoPieces', 'roadBuildingNoSpot'],
    YEAR_OF_PLENTY: ['plentyPlayed'],
    MONOPOLY: ['monopolyPlayed'],
};
const DEV_LEADS = { KNIGHT: true, ROAD_BUILDING: true, YEAR_OF_PLENTY: true, MONOPOLY: true };
const leadOf = Object.fromEntries(Object.entries(LEAD).flatMap(([token, keys]) => keys.map(key => [key, token])));

/** Render a Catan chat descriptor for this viewer, or null when it is not a valid Catan record. */
export function renderCatanRecord(descriptor, translate) {
    const record = readCatanRecord(descriptor);
    if (!record) return null;
    const key = record.code.slice('catan.'.length);
    const p = record.params;
    const t = (path, params) => translate('catan:' + path, params);
    const label = token => ({
        road: t('action.road'), settlement: t('action.settlement'), city: t('action.city'), knight: t('devCard.KNIGHT'),
        dice: t('stats.diceLabel'), robber: t('records.glyphRobber'), vp: t('records.glyphVp'), bank: t('intel.bank'), trade: t('action.trade'),
    })[token] ?? translate(`games:glyphs.${token}`);

    // Glyph params become marker slots so translated text never re-parses player names as glyph tokens.
    const nodes = [];
    const slot = node => `${nodes.push(node) - 1}`;
    const glyph = (token, color) => {
        if (token === 'gold') return <GoldBarsGlyph title={t('stats.col.gold')} />;
        if (token === 'devBack') return <DevCardGlyph title={t('records.glyphDevCard')} />;
        if (Object.hasOwn(DEV_LEADS, token)) return <DevCardGlyph type={token} title={t(`devCard.${token}`)} />;
        return <InlineGlyph token={token} color={color ?? undefined} title={label(token)} />;
    };
    const resource = r => (r ? slot(glyph(r.toLowerCase())) : t('records.thatResource'));
    const bag = (cards, extra = []) => slot(<>{Object.entries(cards).map(([r, n], i) => (
        <Fragment key={r}>{i > 0 && ' '}{glyph(r.toLowerCase())}×{n}</Fragment>
    ))}{extra.map((node, i) => <Fragment key={`extra${i}`}>{Object.keys(cards).length > 0 && ' '}{node}</Fragment>)}</>);
    const names = list => list.join(t('records.listSeparator'));

    const values = { ...p };
    let path = key;
    if (key === 'setupSettlement' && Object.keys(p.gained).length) path = 'setupSettlementGained';
    if (key === 'roadBuilt' && p.free) path = 'roadPlacedFree';
    if (key === 'won' && p.names.length > 1) path = 'wonJoint';
    if (key === 'rolled') values.total = p.d1 + p.d2;
    if (key === 'longestRoadLost' && !p.name) values.name = t('records.previousHolder');
    if (key === 'won') values.names = names(p.names);
    if (key === 'tradeProposed' && !p.targets) path = 'tradeProposedAll';
    if (key === 'tradeProposed' && p.targets) values.targets = names(p.targets);
    if (key === 'monopolyPlayed' && p.count === 0) path = 'monopolyNone';
    if (key === 'timeout') values.action = t(`records.timeoutActions.${p.action}`);
    if (p.terrain) values.terrain = t(`records.terrain.${p.terrain}`);
    if ('resource' in p) values.resource = resource(p.resource);
    if (key === 'bankTrade') Object.assign(values, { give: resource(p.give), want: resource(p.want) });
    if (key === 'bankShort') values.resources = slot(<>{p.resources.map((r, i) => <Fragment key={r}>{i > 0 && ' '}{glyph(r.toLowerCase())}</Fragment>)}</>);
    for (const field of ['gained', 'cards']) if (p[field]) values[field] = bag(p[field]);
    if (key === 'blocked') values.lost = bag(p.lost, p.gold ? [<>{glyph('gold')}×{p.gold}</>] : []);
    if (key === 'tradeProposed' || key === 'tradeDone') Object.assign(values, { give: bag(p.give), want: bag(p.want) });

    let text = t(`records.${path}`, values);
    if (key === 'monopolyPlayed' && p.victims.length) {
        text += t('records.monopolyVictims', { victims: names(p.victims.map(v => t('records.victim', v))) });
    }
    const lead = leadOf[key];
    const parts = text.split(/(\d+)/);
    return (
        <>
            {lead && <>{glyph(lead, p.color)}{' '}</>}
            {parts.map((part, i) => (i % 2 ? <Fragment key={i}>{nodes[Number(part)]}</Fragment> : part))}
        </>
    );
}
