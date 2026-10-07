import { Fragment } from 'react';
import './keyBindings.css';

// Each binding is a chord; separate bindings are alternatives.
export function KeyCaps({ bindings }) {
    return <span className="game-keycaps">
        {bindings.map((keys, index) => <Fragment key={keys.join('+')}>
            {index > 0 && <span className="game-keycaps-join">/</span>}
            <span className="game-keycaps-binding">
                {keys.map((key, keyIndex) => <Fragment key={key}>
                    {keyIndex > 0 && <span className="game-keycaps-join">+</span>}
                    <kbd className="game-keycap">{key}</kbd>
                </Fragment>)}
            </span>
        </Fragment>)}
    </span>;
}

export function KeyBindingsList({ rows }) {
    return <dl className="game-keybindings-list">
        {rows.map(([action, bindings, condition]) => <div className="game-keybindings-row" key={action}>
            <dt>{action}</dt>
            <dd className="game-keybindings-condition">{condition}</dd>
            <dd className="game-keybindings-keys"><KeyCaps bindings={bindings} /></dd>
        </div>)}
    </dl>;
}
