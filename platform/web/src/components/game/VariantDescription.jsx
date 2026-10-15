import { RulesText } from './RulesText.jsx';
import './variantDescription.css';

export function VariantDescription({ description }) {
    if (!description) return null;
    const content = typeof description === 'string' ? { body: description } : description;
    return <div className="variant-description">
        {content.body && <p><RulesText text={content.body} /></p>}
        {content.list && <ul className="variant-description-list">
            {content.list.map((text, index) => <li key={index}><RulesText text={text} /></li>)}
        </ul>}
        {content.after && <p><RulesText text={content.after} /></p>}
    </div>;
}
