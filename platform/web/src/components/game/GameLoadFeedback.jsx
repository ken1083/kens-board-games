import { Component } from 'react';
import { useCopy } from '../../i18n/useCopy.js';

export function GameLoading() {
    const t = useCopy();
    // Same logo as the boot and page loading screens (.boot styles live in index.html);
    // the body background carries the theme.
    return (
        <div className="boot" role="progressbar" aria-label={t('gameFeedback.loading')}>
            <img src="/loading-logo.svg" alt="" />
        </div>
    );
}

export function GameLoadError({ onBackToLobby, title = 'gameFeedback.loadFailed', body = 'gameFeedback.loadBody' }) {
    const t = useCopy();
    return (
        <div className="min-h-screen flex items-center justify-center bg-neutral-100 px-4">
            <div className="text-center" role="alert">
                <h1 className="text-3xl font-bold text-neutral-900 mb-4">{t(title)}</h1>
                <p className="text-neutral-600 mb-6">{t(body)}</p>
                <button type="button" onClick={onBackToLobby}
                    className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700">
                    {t('navigation.backToLobby')}
                </button>
            </div>
        </div>
    );
}

export class GameLoadBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (this.state.failed) return <GameLoadError onBackToLobby={this.props.onBackToLobby} />;
        return this.props.children;
    }
}
