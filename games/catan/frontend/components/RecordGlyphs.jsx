// Small Catan icons: gold bars (map tile, chat records, end-game stats) and dev cards.
import { DevCardBack, DevCardFace } from './DevCard.jsx';

/** Two overlapping gold bars (from goldbar.svg) on a 512 x 512 canvas: flat gold faces with even outlines. The only gold artwork in Catan. */
export function GoldBarsArt() {
    return (
        <>
            <path d="M106 171 158 98 382 300 368 391Z" fill="#C79538" />
            <path d="M158 98 255 76 466 256 382 300Z" fill="#D9AE52" />
            <path d="M382 300 466 256 476 336 368 391Z" fill="#A8761A" />
            <path d="M63 293 161 217 237 281 163 331Z" fill="#E0B54F" />
            <path d="M63 293 163 331 166 434 37 384Z" fill="#C79538" />
            <path d="M163 331 237 281 296 331 166 434Z" fill="#A8761A" />
            <g fill="none" stroke="#805B1D" strokeWidth="7" strokeLinejoin="round">
                <path d="M106 171 158 98 255 76 466 256 476 336 368 391" />
                <path d="M106 171 161 217 237 281 296 331 368 391" />
                <path d="M158 98 382 300 466 256" />
                <path d="M382 300 368 391" />
                <path d="M63 293 161 217" />
                <path d="M166 434 37 384 63 293" />
                <path d="M63 293 163 331 237 281" />
                <path d="M163 331 166 434" />
                <path d="M296 331 166 434" />
            </g>
        </>
    );
}

/** The gold bars sized to sit in a line of text. */
export function GoldBarsGlyph({ title, size = 16 }) {
    return (
        <svg role="img" aria-label={title} viewBox="0 0 512 512" width={size} height={size} style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 1 }}>
            <title>{title}</title>
            <GoldBarsArt />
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
