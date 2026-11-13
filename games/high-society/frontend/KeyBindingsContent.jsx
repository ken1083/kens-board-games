import { KeyBindingsList, KeyBindingsNotes } from '@/components/game/KeyBindingsList.jsx';
import { useCopy } from '@/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    const groups = [
        [t('high-society.headings.auction'), [
            [t('high-society.moveChipFocus.title'), [['←'], ['→']], t('high-society.moveChipFocus.detail')],
            [t('high-society.selectChips.title'), [['Space']], t('high-society.selectChips.detail')],
            [t('high-society.bid.title'), [['Enter']], t('high-society.bid.detail')],
            [t('high-society.pass.title'), [['P']], t('high-society.pass.detail')],
            [t('high-society.clearSelection.title'), [['Esc']], t('high-society.clearSelection.detail')],
        ]],
        [t('high-society.headings.gameEnd'), [
            [t('shared.openRankings.title'), [['Enter']], t('shared.openRankings.detail')],
        ]],
        [t('high-society.headings.navigation'), [
            [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
            [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
            [t('high-society.moveBetweenControls.title'), [['Tab'], ['Shift', 'Tab']], t('high-society.moveBetweenControls.detail')],
            [t('high-society.activateInterfaceButton.title'), [['Enter'], ['Space']], t('high-society.activateInterfaceButton.detail')],
            [t('shared.closeAuctionOverlay.title'), [['Esc']], t('shared.closeAuctionOverlay.detail')],
        ]],
    ];

    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => <section key={title} aria-label={title}>
            <h3>{title}</h3><KeyBindingsList rows={rows} />
        </section>)}
        <KeyBindingsNotes>
            <li>{t('high-society.notes.inactive')}</li>
        </KeyBindingsNotes>
    </div>;
}
