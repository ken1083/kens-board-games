import { Fragment } from 'react';
import { useCopy } from '../../i18n/useCopy.js';
import { RulesText } from './RulesText.jsx';
import './keyBindings.css';

// Each binding is a chord; separate bindings are alternatives.
export function KeyCaps({ bindings }) {
    return <span className="game-keycaps">
        {bindings.map((keys, index) => <span className="game-keycaps-binding" key={keys.join('+')}>
            {index > 0 && <span className="game-keycaps-join">/</span>}
            {keys.map((key, keyIndex) => <Fragment key={key}>
                {keyIndex > 0 && <span className="game-keycaps-join">+</span>}
                <kbd className="game-keycap">{key}</kbd>
            </Fragment>)}
        </span>)}
    </span>;
}

export function KeyBindingsList({ rows, glyphLabels }) {
    return <dl className="game-keybindings-list">
        {rows.map(([action, bindings, condition]) => <div className="game-keybindings-row" key={action}>
            <dt>{action}</dt>
            <dd className="game-keybindings-condition"><RulesText text={condition} glyphLabels={glyphLabels} /></dd>
            <dd className="game-keybindings-keys"><KeyCaps bindings={bindings} /></dd>
        </div>)}
    </dl>;
}

export function KeyBindingsNotes({ children }) {
    const t = useCopy();
    const heading = t('roomPanel.shortcutPause');
    return <section className="game-keybindings-help" aria-label={heading}>
        <h3>{heading}</h3>
        <ul className="game-keybindings-notes">
            <li>{t('roomPanel.shortcutOverlays')}</li>
            <li>{t('roomPanel.shortcutModifiers')}</li>
            {children}
        </ul>
    </section>;
}
