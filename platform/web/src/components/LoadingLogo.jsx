import { useState } from 'react';
import { useCopy } from '../i18n/useCopy.js';

const TEXT_DELAY_MS = 3000;

// The animated loading logo, matching the static boot screen in index.html (whose .boot
// styles show the light or dark file for html.dark). Used by the lazy pages' Suspense
// fallback and GameLoading. The text fades in once the wait reaches 3s.
export default function LoadingLogo({ textKey = 'gameFeedback.loadingPage' }) {
    const t = useCopy();
    // While React's first render replaces the static boot screen, the wait began at page
    // start, so keep counting from there instead of restarting the 3s.
    const [delay] = useState(() => (document.querySelector('#root > .boot-delay')
        ? Math.max(0, TEXT_DELAY_MS - performance.now())
        : TEXT_DELAY_MS));
    const text = t(textKey);
    return (
        <div className="boot" role="progressbar" aria-label={text}>
            <img className="logo-light" src="/loading-logo.svg" alt="" />
            <img className="logo-dark" src="/loading-logo-dark.svg" alt="" />
            <p className="boot-text" aria-hidden="true" style={{ animationDelay: `${delay}ms` }}>{text}</p>
        </div>
    );
}
