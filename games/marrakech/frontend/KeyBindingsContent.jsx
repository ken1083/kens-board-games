import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    return <div className="game-room-keybindings">
        <section aria-label={t('marrakech.headings.turn')}>
            <h3>{t('marrakech.headings.turn')}</h3>
            <KeyBindingsList rows={[
                [t('marrakech.moveBetweenControls.title'), [['Tab'], ['Shift', 'Tab']], t('marrakech.moveBetweenControls.detail')],
                [t('marrakech.moveSelectionFocus.title'), [['↑'], ['↓'], ['←'], ['→']], t('marrakech.moveSelectionFocus.detail')],
                [t('marrakech.selectDirectionOrCell.title'), [['Enter'], ['Space']], t('marrakech.selectDirectionOrCell.detail')],
                [t('marrakech.runAction.title'), [['Enter']], t('marrakech.runAction.detail')],
                [t('marrakech.clearChoice.title'), [['Esc']], t('marrakech.clearChoice.detail')],
            ]} />
        </section>
        <section aria-label={t('marrakech.headings.navigation')}>
            <h3>{t('marrakech.headings.navigation')}</h3>
            <KeyBindingsList rows={[
                [t('shared.openRankings.title'), [['Enter']], t('shared.openRankings.detail')],
                [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
                [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
                [t('shared.switchRoomTabs.title'), [['←'], ['→'], ['Home'], ['End']], t('shared.switchRoomTabs.detail')],
                [t('shared.closeBoardOverlay.title'), [['Esc']], t('shared.closeBoardOverlay.detail')],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>{t('marrakech.notes.shift')}</li>
            <li>{t('marrakech.notes.inactive')}</li>
        </KeyBindingsNotes>
    </div>;
}
