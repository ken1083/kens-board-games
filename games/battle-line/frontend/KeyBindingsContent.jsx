import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';

export function KeyBindingsContent() {
    const t = useCopy('shortcuts');
    const cardCopy = useCopy('battle-line');
    const scout = cardCopy('tactics.SCOUT');
    return <div className="game-room-keybindings">
        <section aria-label={t('battle-line.headings.turn')}>
            <h3>{t('battle-line.headings.turn')}</h3>
            <KeyBindingsList rows={[
                [t('battle-line.confirmAction.title'), [['Enter']], t('battle-line.confirmAction.detail')],
                [t('battle-line.selectCardTargetOrDeck.title'), [['Space']], t('battle-line.selectCardTargetOrDeck.detail')],
                [t('battle-line.moveSelectionFocus.title'), [['←'], ['→'], ['↑'], ['↓']], t('battle-line.moveSelectionFocus.detail')],
                [t('battle-line.scoutDraw.title', { scout }), [['Space']], t('battle-line.scoutDraw.detail')],
                [t('battle-line.clearSelection.title'), [['Esc']], t('battle-line.clearSelection.detail', { scout })],
            ]} />
        </section>
        <section aria-label={t('battle-line.headings.navigation')}>
            <h3>{t('battle-line.headings.navigation')}</h3>
            <KeyBindingsList rows={[
                [t('shared.openRoomPanel.title'), [['O']], t('shared.openRoomPanel.detail')],
                [t('shared.openSettings.title'), [['S']], t('shared.openSettings.detail')],
                [t('battle-line.nextControl.title'), [['Tab']], t('battle-line.nextControl.detail')],
                [t('battle-line.previousControl.title'), [['Shift', 'Tab']], t('battle-line.previousControl.detail')],
                [t('battle-line.activateInterfaceButton.title'), [['Enter'], ['Space']], t('battle-line.activateInterfaceButton.detail')],
                [t('battle-line.viewResult.title'), [['Enter']], t('battle-line.viewResult.detail')],
                [t('battle-line.switchResultTabs.title'), [['←'], ['→'], ['Home'], ['End']], t('battle-line.switchResultTabs.detail')],
                [t('battle-line.analyzeFlag.title'), [['Enter'], ['Space']], t('battle-line.analyzeFlag.detail')],
                [t('shared.switchRoomTabs.title'), [['←'], ['→'], ['Home'], ['End']], t('shared.switchRoomTabs.detail')],
                [t('battle-line.closeOverlay.title'), [['Esc']], t('battle-line.closeOverlay.detail')],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>{t('battle-line.notes.shift')}</li>
            <li>{t('battle-line.notes.inactive')}</li>
        </KeyBindingsNotes>
    </div>;
}
