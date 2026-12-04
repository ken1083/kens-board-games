import { parseInlineTokens } from './InlineGlyph.jsx';
import { useCopy } from '../../i18n/useCopy.js';

/** Rule text with **bold** runs and {{glyph}} icons. Icon tooltips follow the current language. */
export function RulesText({ text, glyphLabels }) {
    const t = useCopy();
    if (typeof text !== 'string') return text;
    const labels = glyphLabels ?? t('games:glyphs', { returnObjects: true });
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
        part.startsWith('**') && part.endsWith('**')
            ? <strong key={index}>{parseInlineTokens(part.slice(2, -2), labels)}</strong>
            : <span key={index}>{parseInlineTokens(part, labels)}</span>);
}
