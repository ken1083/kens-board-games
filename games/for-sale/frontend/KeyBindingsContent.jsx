import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    const groups = [
        [t('for-sale.headings.buying'), [
            [t('for-sale.raiseBid.title'), [['='], ['+']], t('for-sale.raiseBid.detail')],
            [t('for-sale.lowerBid.title'), [['-'], ['_']], t('for-sale.lowerBid.detail')],
            [t('for-sale.submitBid.title'), [['Enter']], t('for-sale.submitBid.detail')],
            [t('for-sale.pass.title'), [['P']], t('for-sale.pass.detail')],
        ]],
        [t('for-sale.headings.selling'), [
            [t('for-sale.moveHandFocus.title'), [['←'], ['→']], t('for-sale.moveHandFocus.detail')],
            [t('for-sale.selectProperty.title'), [['Space']], t('for-sale.selectProperty.detail')],
            [t('for-sale.playProperty.title'), [['Enter']], t('for-sale.playProperty.detail')],
            [t('for-sale.clearSelection.title'), [['Esc']], t('for-sale.clearSelection.detail')],
        ]],
        [t('for-sale.headings.gameEnd'), [
            [t('shared.openRankings.title'), [['Enter']], t('shared.openRankings.detail')],
        ]],
        [t('for-sale.headings.navigation'), [
            [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
            [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
            [t('for-sale.nextControl.title'), [['Tab']], t('for-sale.nextControl.detail')],
            [t('shared.previousControlInDialog.title'), [['Shift', 'Tab']], t('shared.previousControlInDialog.detail')],
            [t('for-sale.activateInterfaceButton.title'), [['Enter'], ['Space']], t('for-sale.activateInterfaceButton.detail')],
            [t('shared.closeAuctionOverlay.title'), [['Esc']], t('shared.closeAuctionOverlay.detail')],
        ]],
    ];

    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => (
            <section key={title} aria-label={title}>
                <h3>{title}</h3>
                <KeyBindingsList rows={rows} />
            </section>
        ))}
        <KeyBindingsNotes>
            <li>{t('for-sale.notes.shift')}</li>
            <li>{t('for-sale.notes.inactive')}</li>
            <li>{t('for-sale.notes.sellingExample')}</li>
        </KeyBindingsNotes>
    </div>;
}
