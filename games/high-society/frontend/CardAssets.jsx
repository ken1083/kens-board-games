import './card-assets.css';
import { useCopy } from '@/i18n/useCopy.js';
import { RefinedEngraving } from './RefinedEngraving.jsx';

const SPECIAL_MARKS = {
    PRESTIGE: '×2',
    FAUX_PAS: '!',
    PASSE: '−5',
    SCANDALE: '×½',
};

export function Engraving({ kind }) {
    const art = {
        1: <><path d="M52 23h13v12l7 16v51H45V51l7-16Z" /><path d="M52 28h13M45 64h27M45 87h27M94 28h20v20c0 17-20 17-20 0ZM104 61v32m-11 0h22M94 41h20" /><path className="hsa-art-gold" d="m55 72 6 5-6 5-6-5ZM108 16l3-6m6 13 6-2M96 17l-2-6" /></>,
        2: <><path d="M68 21h24v13H68Zm-7 13h38v11H61ZM53 45h54l8 13v43H45V58Z" /><path d="M63 63h34v22H63Z" /><path className="hsa-art-gold" d="m80 65 8 9-8 9-8-9ZM58 52h44M53 95h54" /></>,
        3: <><path d="M42 25c-13 25-5 73 38 76 43-3 51-51 38-76" className="hsa-art-gold" />{[[40,33],[39,46],[41,59],[47,72],[56,83],[68,89],[92,89],[104,83],[113,72],[119,59],[121,46],[120,33]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" />)}<path d="m80 91 10 12-10 11-10-11Z" /><path className="hsa-art-gold" d="m72 17 8-6 8 6-8 13Z" /></>,
        4: <><circle cx="80" cy="69" r="37" /><circle cx="80" cy="69" r="30" /><path d="M73 28V17h14v11M70 16c0-13 20-13 20 0M80 43v6m26 20h-6M80 95v-6M54 69h6M80 69V51m0 18 13 8" /><path className="hsa-art-gold" d="m80 33 3 4-3 4-3-4Zm0 64 3 4-3 4-3-4Z" /></>,
        5: <><path d="M68 18h24l-5 16 13 19-7 14 27 38H40l27-38-7-14 13-19ZM70 67h20M80 34v29M80 5v13M71 9h18" /><path className="hsa-art-gold" d="m53 91 14-18m40 18L93 73M59 100l16-25m26 25L85 75M66 51h28" /></>,
        6: <><path d="M22 72h17l15-25h43l22 25h19v19H22ZM49 72l12-19h30l15 19ZM77 53v19M38 91h79" /><circle cx="48" cy="89" r="12" /><circle cx="119" cy="89" r="12" /><circle cx="48" cy="89" r="5" /><circle cx="119" cy="89" r="5" /><path className="hsa-art-gold" d="M25 80h13m91 0h7M57 79h44M39 38h69" /></>,
        7: <><path d="M80 13v73H35Zm6 17v56h38ZM27 93h106l-13 14H41Z" /><path className="hsa-art-gold" d="M44 81 75 29M28 114c9-5 14-5 23 0 9-5 14-5 23 0 9-5 14-5 23 0 9-5 14-5 23 0 9-5 14-5 23 0M86 13l17 6-17 7" /></>,
        8: <><path d="M36 107V42l44-25 44 25v65ZM30 42h100M48 107V52h23v55m18 0V52h23v55M40 30h80M74 107V80h12v27" /><path d="M54 60h11v15H54Zm41 0h11v15H95ZM54 84h11v13H54Zm41 0h11v13H95Z" /><path className="hsa-art-gold" d="M46 47h68M31 112h98M77 32h6" /></>,
        9: <><path d="M40 13h80v77H40ZM47 20h66v63H47ZM67 109V96h26v13ZM61 110h38M80 46c-17 0-17-21 0-21 12 0 16 14 6 20l12 24H62l12-24" /><path className="hsa-art-gold" d="M52 76h56M80 8V3m-8 5h16M27 35h6m94 0h6M27 64h6m94 0h6" /></>,
        10: <><path d="M20 107V59l20-18 18 18v48Zm38 0V48l22-21 22 21v59Zm44 0V59l18-18 20 18v48ZM17 59h44m-6-11h50m-6 11h44M72 107V80h16v27M27 69h10v13H27Zm16 0h9v13h-9Zm23-12h10v13H66Zm18 0h10v13H84Zm24 12h9v13h-9Zm16 0h10v13h-10Z" /><path className="hsa-art-gold" d="M80 12v15m0-15 15 4-15 5M16 112h128M41 27v14m79-14v14" /></>,
        PRESTIGE: <><path d="m80 27 19 22-19 25-19-25ZM61 49h38M80 27l-7 22 7 25 7-25Z" /><path className="hsa-art-gold" d="M72 103C36 91 25 60 43 28m45 75c36-12 47-43 29-75M65 109l15-10 15 10" />{[0,1,2,3].map(i => <g key={i} transform={`translate(0 ${i * 17})`}><path d="M40 35c-15-8-18-19-15-22 10 0 18 11 15 22ZM120 35c15-8 18-19 15-22-10 0-18 11-15 22Z" /></g>)}</>,
        FAUX_PAS: <><path d="M57 17h45v31c0 23-45 23-45 0ZM80 66v34m-19 0h39M57 32h45" /><path className="hsa-art-gold" d="m78 17-8 22 17 7-13 20M43 77l-12 9m16 2-7 14m72-28 13 8" /><path d="m106 88 9 9m0-9-9 9" /></>,
        PASSE: <><path d="M80 43v62m0-22c-25-15-34-8-34-8 2 12 15 18 34 8m0-18c16-18 28-12 28-12-1 14-10 21-28 20M80 44c-25 8-31-6-24-14-3-17 17-18 24-10 14-12 29-1 23 10 10 12-5 26-23 14Z" /><path className="hsa-art-gold" d="M67 30c9-13 20-2 17 6m30 51c8-4 13-2 14 2-2 9-10 14-17 15 6-6 7-11 3-17M42 106h58" /></>,
        SCANDALE: <><path d="M40 23c27 17 53 17 80 0v38c0 28-22 43-40 49-18-6-40-21-40-49ZM49 49c9-9 18-9 27 0-9 7-18 7-27 0Zm35 0c9-9 18-9 27 0-9 7-18 7-27 0ZM63 83c11-9 23-9 34 0" /><path className="hsa-art-gold" d="m88 31-13 30 12 6-15 35M25 28l8 4m94 0 8-4" /></>,
    }[kind];
    return <svg className="hsa-art" viewBox="0 0 160 120" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{art}</svg>;
}

export function StatusFace({ card, compact = false, refined = true, className = '' }) {
    const t = useCopy('high-society');
    const luxury = card.type === 'LUXURY';
    const kind = luxury ? card.value : card.type === 'PRESTIGE' ? 'PRESTIGE' : card.disgrace;
    const mark = luxury ? card.value : SPECIAL_MARKS[kind];
    const category = t(card.type === 'DISGRACE' ? 'assets.disgraceCategory' : `cards.${card.type}.name`);
    const name = t(luxury ? `cards.luxuryNames.${card.value - 1}` : `cards.${kind}.name`);
    const effect = luxury ? '' : t(`cards.${kind}.assetEffect`, { defaultValue: t(`cards.${kind}.effect`) });
    const label = luxury ? t('assets.luxury', { value: card.value, name }) : t('assets.special', { name, effect });
    const tone = luxury ? 'luxury' : kind === 'PRESTIGE' ? 'prestige' : 'disgrace';
    return <div className={`hsa-status hsa-${tone}${compact ? ' hsa-compact' : ''}${refined ? ' hsa-refined' : ''}${className ? ` ${className}` : ''}`} role="img"
        aria-label={card.green ? t('assets.greenLabel', { label }) : label}>
        <div className="hsa-status-inner">
            <span className="hsa-index hsa-index-top">{mark}</span>
            <span className="hsa-index hsa-index-bottom" aria-hidden="true">{mark}</span>
            {card.green && <span className="hsa-green-seal" aria-hidden="true"><span>◆</span><small>{t('assets.green')}</small></span>}
            <span className="hsa-category">{category}</span>
            {refined ? <RefinedEngraving kind={kind} /> : <Engraving kind={kind} />}
            <div className="hsa-caption">
                <strong>{mark}</strong>
                <span className="hsa-card-name">{name}</span>
            </div>
            <strong className="hsa-compact-value" aria-hidden="true">{mark}</strong>
        </div>
    </div>;
}

export function MoneyFace({ value, compact = false }) {
    const t = useCopy('high-society');
    return <div className={`hsa-money${compact ? ' hsa-money-compact' : ''}`} role="img" aria-label={t('assets.money', { value })}>
        <span className="hsa-money-corner" aria-hidden="true">{value}</span>
        <span className="hsa-money-heading">HIGH SOCIETY</span>
        <strong>{value}</strong>
        <span className="hsa-money-unit">{t('assets.moneyUnit')}</span>
        <span className="hsa-money-corner hsa-money-corner-end" aria-hidden="true">{value}</span>
    </div>;
}

export function MoneyChip({ value, compact = false, hidden = false }) {
    const t = useCopy('high-society');
    return <div className={`hsa-chip${compact ? ' hsa-chip-compact' : ''}${hidden ? ' hsa-chip-back' : ''}`}
        role="img" aria-label={t(hidden ? 'assets.chipBack' : 'assets.chip', { value })}>
        <div className="hsa-chip-core">
            <span className="hsa-chip-brand">HS</span>
            <strong>{hidden ? 'HS' : value}</strong>
        </div>
    </div>;
}

export function CardBack({ money = false }) {
    const t = useCopy('high-society');
    return <div className={`hsa-back${money ? ' hsa-back-money' : ''}`} role="img" aria-label={t(money ? 'assets.moneyBack' : 'assets.statusBack')}>
        <div className="hsa-back-frame"><span>HIGH SOCIETY</span><strong>HS</strong><span>{money ? 'PRIVATE RESERVE' : 'LE GRAND SALON'}</span></div>
    </div>;
}
