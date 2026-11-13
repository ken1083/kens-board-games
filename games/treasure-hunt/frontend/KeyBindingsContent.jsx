import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    return <div className="game-room-keybindings">
        <section aria-label={t('treasure-hunt.headings.board')}>
            <h3>{t('treasure-hunt.headings.board')}</h3>
            <KeyBindingsList rows={[
                [t('treasure-hunt.moveBetweenControls.title'), [['Tab'], ['Shift', 'Tab']], t('treasure-hunt.moveBetweenControls.detail')],
                [t('treasure-hunt.moveBoardFocus.title'), [['↑'], ['↓'], ['←'], ['→']], t('treasure-hunt.moveBoardFocus.detail')],
                [t('treasure-hunt.selectCell.title'), [['Enter'], ['Space']], t('treasure-hunt.selectCell.detail')],
                [t('treasure-hunt.confirmCell.title'), [['Enter']], t('treasure-hunt.confirmCell.detail')],
                [t('treasure-hunt.clearChoice.title'), [['Esc']], t('treasure-hunt.clearChoice.detail')],
            ]} />
        </section>
        <section aria-label={t('treasure-hunt.headings.navigation')}>
            <h3>{t('treasure-hunt.headings.navigation')}</h3>
            <KeyBindingsList rows={[
                [t('shared.openRankings.title'), [['Enter']], t('shared.openRankings.detail')],
                [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
                [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
                [t('shared.switchRoomTabs.title'), [['←'], ['→'], ['Home'], ['End']], t('shared.switchRoomTabs.detail')],
                [t('shared.closeBoardOverlay.title'), [['Esc']], t('shared.closeBoardOverlay.detail')],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>{t('treasure-hunt.notes.shift')}</li>
            <li>{t('treasure-hunt.notes.inactive')}</li>
        </KeyBindingsNotes>
    </div>;
}
