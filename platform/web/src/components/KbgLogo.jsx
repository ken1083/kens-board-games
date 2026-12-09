import { useId } from 'react';

// Static KBG logo (same geometry as public/favicon.svg and the loading logo). Inline so it
// follows the site's own html.dark theme, not the OS preference an <img> SVG would see.
export default function KbgLogo({ className }) {
    const mask = `kbg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    return (
        <svg viewBox="-20 -15 700 490" className={className} aria-hidden="true">
            <defs>
                <mask id={mask}>
                    <rect x="-20" y="-15" width="700" height="490" fill="white" />
                    <path fill="black" d="M367 100 L399 100 L399 137 Q383 150 383 177 Q383 150 367 137Z" />
                    <path fill="black" d="M367 340 L399 340 L399 303 Q383 290 383 263 Q383 290 367 303Z" />
                    <circle fill="black" cx="256" cy="220" r="83" />
                    <circle fill="black" cx="510" cy="220" r="83" />
                </mask>
            </defs>
            <g className="fill-[#08275b] dark:fill-[#e6e6e6]">
                <g mask={`url(#${mask})`}>
                    <path d="M117 220V49A44 44 0 0 1 205 49V220Z" />
                    <circle cx="256" cy="220" r="139" />
                    <circle cx="510" cy="220" r="139" />
                    <path d="M561 220H649V308C649 397 598 455 513 455C479 455 445 444 419 425C400 411 397 386 411 367C424 349 447 347 465 359C481 370 496 375 515 375C552 375 573 351 573 312Z" />
                </g>
                <circle cx="275" cy="220" r="26" />
                <circle cx="529" cy="220" r="26" />
            </g>
            <path className="stroke-[#e0603a] dark:stroke-[#ff7a52]" d="M20 135L64 168M20 273L64 240" fill="none" strokeWidth="40" strokeLinecap="round" />
        </svg>
    );
}
