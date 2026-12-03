// Small Catan icons shared by chat records and the end-game stats: gold bars and dev cards.
import { DevCardBack, DevCardFace } from './DevCard.jsx';

/** Two tapered gold bars, one across the other; three shades give the top, side and end faces. */
export function GoldBarsGlyph({ title, size = 16 }) {
    return (
        <svg role="img" aria-label={title} viewBox="0 0 32 32" width={size} height={size} style={{ verticalAlign: 'middle', marginRight: 1 }}>
            <title>{title}</title>
            <g stroke="#5c3d0a" strokeWidth="1.6" strokeLinejoin="round">
                <path d="M8.2 8.3 12.2 5.6 25.8 16.7 21.8 19.4Z" fill="#f3d36b" />
                <path d="M6 14 22 27 21.8 19.4 8.2 8.3Z" fill="#d9a72c" />
                <path d="M22 27 28 23 25.8 16.7 21.8 19.4Z" fill="#b5821b" />
                <path d="M3.9 20.9 13.9 14.6 18.1 17.1 8.2 23.4Z" fill="#f3d36b" />
                <path d="M2 26.5 8 30 8.2 23.4 3.9 20.9Z" fill="#b5821b" />
                <path d="M8 30 20 22.5 18.1 17.1 8.2 23.4Z" fill="#d9a72c" />
            </g>
        </svg>
    );
}

/** A development card face (or the card back when `type` is omitted), sized to sit in a line of text. */
export function DevCardGlyph({ type, title, height = 18 }) {
    return (
        <span role="img" aria-label={title} title={title}
            style={{ display: 'inline-block', width: Math.round(height * 0.75), height, verticalAlign: 'middle', lineHeight: 0 }}>
            {type ? <DevCardFace type={type} /> : <DevCardBack />}
        </span>
    );
}
