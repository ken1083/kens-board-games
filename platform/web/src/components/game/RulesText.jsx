import { parseInlineTokens } from './InlineGlyph.jsx';

export function RulesText({ text }) {
    if (typeof text !== 'string') return text;
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
        part.startsWith('**') && part.endsWith('**')
            ? <strong key={index}>{parseInlineTokens(part.slice(2, -2))}</strong>
            : <span key={index}>{parseInlineTokens(part)}</span>);
}
