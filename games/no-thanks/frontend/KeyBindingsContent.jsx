import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    const groups = [
        [t('no-thanks.headings.turn'), [
            [t('no-thanks.pass.title'), [['N']], t('no-thanks.pass.detail')],
            [t('no-thanks.take.title'), [['T']], t('no-thanks.take.detail')],
        ]],
        [t('no-thanks.headings.gameEnd'), [
            [t('shared.openRankings.title'), [['Enter']], t('shared.openRankings.detail')],
        ]],
        [t('no-thanks.headings.navigation'), [
            [t('no-thanks.nextControl.title'), [['Tab']], t('no-thanks.nextControl.detail')],
            [t('no-thanks.previousControl.title'), [['Shift', 'Tab']], t('no-thanks.previousControl.detail')],
            [t('no-thanks.activateButton.title'), [['Enter'], ['Space']], t('no-thanks.activateButton.detail')],
            [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
            [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
            [t('no-thanks.closeOverlay.title'), [['Esc']], t('no-thanks.closeOverlay.detail')],
        ]],
    ];

    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => <section key={title} aria-label={title}>
            <h3>{title}</h3>
            <KeyBindingsList rows={rows} />
        </section>)}
        <KeyBindingsNotes>
            <li>{t('no-thanks.notes.inactive')}</li>
            <li>{t('no-thanks.notes.shift')}</li>
        </KeyBindingsNotes>
    </div>;
}
