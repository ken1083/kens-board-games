import { Fragment } from 'react';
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

export function KeyBindingsList({ rows }) {
    return <dl className="game-keybindings-list">
        {rows.map(([action, bindings, condition]) => <div className="game-keybindings-row" key={action}>
            <dt>{action}</dt>
            <dd className="game-keybindings-condition"><RulesText text={condition} /></dd>
            <dd className="game-keybindings-keys"><KeyCaps bindings={bindings} /></dd>
        </div>)}
    </dl>;
}

export function KeyBindingsNotes({ children }) {
    return <section className="game-keybindings-help" aria-label="快捷键何时暂停">
        <h3>快捷键何时暂停</h3>
        <ul className="game-keybindings-notes">
            <li>正在输入或输入法组字、菜单或弹窗打开时，游戏区域快捷操作暂停。面板内的导航与按钮按键仍按面板规则工作。</li>
            <li>Ctrl / Alt / Meta 组合不触发游戏区域快捷操作。长按不会重复触发游戏区域快捷操作。</li>
            {children}
        </ul>
    </section>;
}
