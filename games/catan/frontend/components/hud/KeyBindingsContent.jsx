import { KeyBindingsList, KeyBindingsNotes } from '../../../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../../../platform/web/src/i18n/useCopy.js';

export default function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    const glyphLabels = t('games:glyphs', { returnObjects: true });
    const groups = [
        {
            title: t('catan.headings.turn'), rows: [
                [t('catan.rollDice.title'), [['R']], t('catan.rollDice.detail')],
                [t('catan.endTurn.title'), [['E']], t('catan.endTurn.detail')],
                [t('catan.buildRoad.title'), [['1']], t('catan.buildRoad.detail')],
                [t('catan.buildSettlement.title'), [['2']], t('catan.buildSettlement.detail')],
                [t('catan.upgradeCity.title'), [['3']], t('catan.upgradeCity.detail')],
                [t('catan.buyDevelopmentCard.title'), [['D']], t('catan.buyDevelopmentCard.detail', { skipInterpolation: true })],
                [t('catan.playDevelopmentCard.title'), [['Enter'], ['Space']], t('catan.playDevelopmentCard.detail')],
                [t('catan.openTrade.title'), [['T']], t('catan.openTrade.detail')],
            ]
        },
        {
            title: t('catan.headings.panels'), rows: [
                [t('catan.openResults.title'), [['Enter']], t('catan.openResults.detail')],
                [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
                [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
                [t('catan.nextControl.title'), [['Tab']], t('catan.nextControl.detail')],
                [t('shared.previousControlInDialog.title'), [['Shift', 'Tab']], t('shared.previousControlInDialog.detail')],
                [t('catan.activateButton.title'), [['Enter'], ['Space']], t('catan.activateButton.detail')],
                [t('catan.closeDialog.title'), [['Esc']], t('catan.closeDialog.detail')],
                [t('catan.viewOverflow.title'), [['←'], ['→']], t('catan.viewOverflow.detail')],
            ]
        },
    ];
    const closeRules = [
        [t('catan.closePendingAction.title'), [['Esc']], t('catan.closePendingAction.detail')],
        [t('catan.closeDevelopmentCardChoice.title'), [['Esc']], t('catan.closeDevelopmentCardChoice.detail')],
        [t('catan.closeTrade.title'), [['Esc']], t('catan.closeTrade.detail')],
        [t('catan.closeResults.title'), [['Esc']], t('catan.closeResults.detail')],
    ];

    return <div className="game-room-keybindings">
        {groups.map(group => <section key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <KeyBindingsList rows={group.rows} glyphLabels={glyphLabels} />
        </section>)}
        <section aria-label={t('catan.headings.escape')}>
            <h3>{t('catan.headings.escape')}</h3>
            <KeyBindingsList rows={closeRules} />
        </section>
        <KeyBindingsNotes>
            <li>{t('catan.notes.buildLimits')}</li>
            <li>{t('catan.notes.waitingForGold')}</li>
        </KeyBindingsNotes>
        <section aria-label={t('catan.headings.map')}>
            <h3>{t('catan.headings.map')}</h3>
            <ul className="game-keybindings-notes">
                <li>{t('catan.mapControls.keyboard')}</li>
                <li>{t('catan.mapControls.build')}</li>
                <li>{t('catan.mapControls.robber')}</li>
                <li>{t('catan.mapControls.touch')}</li>
                <li>{t('catan.mapControls.touchRobber')}</li>
                <li>{t('catan.mapControls.mouse')}</li>
            </ul>
        </section>
    </div>;
}
