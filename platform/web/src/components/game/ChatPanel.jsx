import { useState, useRef, useLayoutEffect, useId, useCallback } from 'react';
import { Send, LoaderCircle, RotateCcw, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { CHAT_MAX_CHARACTERS } from '@shared/constants';
import { readSystemChatMessage } from '@shared/system-chat-message.js';
import { NO_THANKS_RECORD_CODES } from '@games/no-thanks/shared/feedback.js';
import { InlineGlyph, parseInlineTokens } from './InlineGlyph.jsx';
import { chatHistoryId, latestChatCursor, unreadChatCount, chatDisplayEntries } from '../../lib/chat-history';
import { useCopy } from '../../i18n/useCopy.js';
import { useLocale } from '../../core/contexts/LocaleContext.jsx';
import { renderForSaleRecord } from '../../i18n/forSaleCopy.js';
import { renderTreasureHuntRecord } from '../../i18n/treasureHuntCopy.js';
import { renderMarrakechRecord } from '../../i18n/marrakechCopy.js';
import { readLegacyNoThanksReveal, renderNoThanksRecord } from '../../i18n/noThanksCopy.js';
import { renderHighSocietyRecord } from '../../i18n/highSocietyCopy.js';
import { renderBattleLineRecord } from '../../i18n/battleLineCopy.js';
import { renderCatanRecord } from '../../i18n/catanCopy.jsx';

const formatTime = time => Number.isFinite(time) ? new Date(time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';

function ChatDate({ message }) {
    const date = new Date(message.time);
    return <div data-chat-divider="" className="cp-meta flex items-center gap-2 my-4 text-xs text-neutral-500"><span className="flex-1 border-t border-current opacity-20" /><time dateTime={date.toISOString()}>{date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })} · {formatTime(message.time)}</time><span className="flex-1 border-t border-current opacity-20" /></div>;
}

export function ChatPanel({ chatLog, currentPlayerId, chatContainerRef, onSendChat, sendState = { status: 'idle' }, draft, onDraftChange, scrollStateRef, displayStateRef, displayPreferences, onDisplayChange, readCount, onRead, isVisible = true }) {
    const t = useCopy('chat');
    const gameCopy = useCopy('for-sale');
    const { locale } = useLocale();
    const [localDraft, setLocalDraft] = useState('');
    const historyId = chatHistoryId(chatLog);
    const [localReadCount, setLocalReadCount] = useState(() => ({ historyId, value: latestChatCursor(chatLog) }));
    const markLocalRead = useCallback(value => setLocalReadCount(previous =>
        previous.value === value && previous.historyId === historyId ? previous : { historyId, value }), [historyId]);
    const localScrollState = useRef({ top: 0, following: true });
    const containerRef = useRef(null);
    const inputRef = useRef(null);
    const view = scrollStateRef || localScrollState;
    const localDisplayState = useRef({ preferences: { filter: 'all', folded: false, expanded: [] }, scroll: {} });
    const displayStore = displayStateRef || localDisplayState;
    const [localDisplay, setLocalDisplay] = useState(() => displayStore.current.preferences);
    const display = displayPreferences ?? localDisplay;
    const setDisplay = onDisplayChange ?? setLocalDisplay;
    const { filter, folded, expanded } = display;
    const entries = chatDisplayEntries(chatLog, filter, folded);
    const visibleCount = entries.reduce((count, entry) => count + entry.indices.length, 0);
    const chatInput = draft ?? localDraft;
    const setChatInput = onDraftChange || setLocalDraft;
    const messageCount = latestChatCursor(chatLog);
    const latestMessageCount = useRef(messageCount);
    const unreadCount = unreadChatCount(chatLog, readCount ?? localReadCount);
    const jumpLabel = t(filter === 'system' ? 'unreadChat' : 'unreadMessages', { count: unreadCount });
    const feedbackId = useId();
    const characterCount = Array.from(chatInput).length;
    const tooLong = characterCount > CHAT_MAX_CHARACTERS;
    const sending = sendState.status === 'sending';
    const failed = sendState.status === 'error';
    const failureText = failed ? (sendState.code
        ? t('errors.' + sendState.code, { limit: CHAT_MAX_CHARACTERS, defaultValue: sendState.error || t('errors.generic') })
        : sendState.error || t('errors.generic')) : '';
    const showLimit = characterCount >= CHAT_MAX_CHARACTERS * 0.8;

    useLayoutEffect(() => {
        latestMessageCount.current = messageCount;
        const node = containerRef.current;
        if (!node || !isVisible) return;
        if (chatContainerRef) chatContainerRef.current = node;
        if (view.current.following) node.scrollTop = node.scrollHeight;
        else if (view.current.anchorId && node.querySelectorAll) {
            let anchor = [...node.querySelectorAll('[data-chat-entry]')].find(entry => entry.dataset.chatEntry === view.current.anchorId);
            if (anchor?.getClientRects && !anchor.getClientRects().length) anchor = anchor.closest('details')?.querySelector('summary');
            node.scrollTop = anchor
                ? node.scrollTop + anchor.getBoundingClientRect().top - node.getBoundingClientRect().top - view.current.anchorOffset
                : 0;
        } else node.scrollTop = view.current.top;
        const markVisibleLatestRead = () => {
            if (filter === 'system' || !view.current.following || document.visibilityState === 'hidden') return;
            markLocalRead(messageCount);
            onRead?.(messageCount);
        };
        const frame = requestAnimationFrame(markVisibleLatestRead);
        document.addEventListener('visibilitychange', markVisibleLatestRead);
        const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
            if (view.current.following) node.scrollTop = node.scrollHeight;
        });
        resize?.observe(node);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener('visibilitychange', markVisibleLatestRead);
            resize?.disconnect();
        };
    }, [chatLog, chatContainerRef, isVisible, messageCount, onRead, view, markLocalRead, filter, folded, expanded, sendState.status]);

    useLayoutEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        const sizeInput = () => {
            input.style.height = '44px';
            const borderHeight = input.offsetHeight - input.clientHeight;
            input.style.height = `${Math.min(input.scrollHeight + borderHeight, 100)}px`;
        };
        sizeInput();
        let inputWidth = input.offsetWidth;
        const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
            if (input.offsetWidth === inputWidth) return;
            inputWidth = input.offsetWidth;
            sizeInput();
        });
        resize?.observe(input);
        return () => resize?.disconnect();
    }, [chatInput]);

    const saveDisplayStore = next => {
        if (displayStateRef) displayStateRef.current = next;
        else localDisplayState.current = next;
    };
    const changeDisplay = updates => {
        const next = { ...displayStore.current.preferences, ...updates };
        saveDisplayStore({ ...displayStore.current, preferences: next });
        setDisplay(next);
    };
    const saveScroll = saved => {
        if (scrollStateRef) scrollStateRef.current = saved;
        else localScrollState.current = saved;
    };
    const changeFilter = next => {
        const currentFilter = displayStore.current.preferences.filter;
        if (next === currentFilter) return;
        saveDisplayStore({ ...displayStore.current, scroll: { ...displayStore.current.scroll, [currentFilter]: { ...view.current } } });
        saveScroll(displayStore.current.scroll[next] || { top: 0, following: false });
        changeDisplay({ filter: next });
    };
    const jumpToLatest = (nextFilter = displayStore.current.preferences.filter === 'system' ? 'chat' : displayStore.current.preferences.filter) => {
        const previousFilter = displayStore.current.preferences.filter;
        changeFilter(nextFilter);
        saveScroll({ top: 0, following: true });
        const node = containerRef.current;
        if (!node || !isVisible || nextFilter !== previousFilter || document.visibilityState === 'hidden') return;
        node.scrollTop = node.scrollHeight;
        saveScroll({ top: node.scrollTop, following: true });
        markLocalRead(latestMessageCount.current);
        onRead?.(latestMessageCount.current);
    };
    const rememberScroll = event => {
        const node = event.currentTarget;
        const following = node.scrollHeight - node.clientHeight - node.scrollTop < 24;
        const saved = { top: node.scrollTop, following };
        const anchor = !following && [...(node.querySelectorAll?.('[data-chat-entry]') || [])]
            .find(entry => (!entry.getClientRects || entry.getClientRects().length) && entry.getBoundingClientRect().bottom > node.getBoundingClientRect().top);
        if (anchor) {
            saved.anchorId = anchor.dataset.chatEntry;
            saved.anchorOffset = anchor.getBoundingClientRect().top - node.getBoundingClientRect().top;
        }
        saveScroll(saved);
        if (isVisible && filter !== 'system' && following && document.visibilityState !== 'hidden') {
            markLocalRead(messageCount);
            onRead?.(messageCount);
        }
    };

    const sendChat = async (e) => {
        e.preventDefault();
        if (chatInput.trim() && !tooLong && !sending) {
            const result = await onSendChat(chatInput);
            if (!result?.success) return;
            if (!onDraftChange) setChatInput('');
            jumpToLatest('all');
        }
    };

    const renderMessage = (i, divider = false) => {
        const msg = chatLog[i];
        const previous = chatLog[i - 1];
        const hasTime = Number.isFinite(msg.time);
        const timeLabel = hasTime ? formatTime(msg.time) : '';
        const grouped = !divider && !msg.isSystem && msg.senderId && previous?.senderId === msg.senderId
            && previous.senderSeat === msg.senderSeat
            && !previous.isSystem && hasTime && Number.isFinite(previous.time)
            && msg.time >= previous.time && msg.time - previous.time <= 5 * 60 * 1000;
        const self = Boolean(msg.senderId && msg.senderId === currentPlayerId);
        const restart = msg.isSystem && msg.systemType === 'restart' && !msg.isPrivate;
        const descriptor = msg.isSystem ? readSystemChatMessage(msg.message) : null;
        const legacyNoThanksReveal = msg.isSystem && msg.gameId === 'no-thanks' && !descriptor
            ? readLegacyNoThanksReveal(msg.text) : null;
        const literalGameRecord = msg.gameId === 'for-sale' || msg.gameId === 'treasure-hunt' || msg.gameId === 'marrakech' || msg.gameId === 'no-thanks' || msg.gameId === 'high-society' || msg.gameId === 'battle-line';
        const localized = descriptor ? renderForSaleRecord(descriptor, gameCopy, locale)
            ?? renderTreasureHuntRecord(descriptor, t)
            ?? renderMarrakechRecord(descriptor, t, locale)
            ?? renderNoThanksRecord(descriptor, t, locale)
            ?? renderHighSocietyRecord(descriptor, t)
            ?? renderBattleLineRecord(descriptor, t, locale)
            ?? renderCatanRecord(descriptor, t)
            ?? t(`systemMessages.${descriptor.code}`, descriptor.params) : null;
        return (
            <div key={msg.id ?? i} data-chat-entry={msg.id ?? i} className={`text-sm min-w-0 ${grouped ? 'mt-1' : 'mt-3'}`} style={{ overflowWrap: 'anywhere' }}>
                {divider && <ChatDate message={msg} />}
                {restart ? (
                    <div data-chat-message="restart" className="cp-meta border-y border-dashed border-neutral-300 py-3 text-center text-neutral-600 font-semibold"><RotateCcw size={14} className="inline mr-1.5" aria-hidden="true" />{localized ?? msg.text}<time className="block mt-1 text-xs font-normal">{timeLabel}</time></div>
                ) : msg.isSystem ? (
                    <div data-chat-message={msg.isPrivate ? 'private' : 'system'} className={`border rounded-xl p-2.5 ${msg.isPrivate ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
                        <div className={`flex items-start justify-between gap-2 text-xs font-bold mb-1 ${msg.isPrivate ? 'text-amber-700' : 'text-blue-600'}`}><span>{t(msg.isPrivate ? 'private' : 'system')}</span><time className="shrink-0 font-normal">{timeLabel}</time></div>
                        <div className={`min-w-0 leading-relaxed whitespace-pre-wrap ${msg.isPrivate ? 'text-amber-800' : 'text-blue-800'}`}>
                            {(descriptor?.code === NO_THANKS_RECORD_CODES.revealed || legacyNoThanksReveal) && <><InlineGlyph token="card" title={t('no-thanks:records.cardGlyph')} />{' '}</>}
                            {localized ?? legacyNoThanksReveal ?? (literalGameRecord ? msg.text : parseInlineTokens(msg.text, t('games:glyphs', { returnObjects: true })))}
                        </div>
                    </div>
                ) : (
                    <div data-chat-message={self ? 'self' : 'peer'} className={`flex items-start gap-2 ${self ? 'flex-row-reverse' : ''}`}>
                        <span className="w-8 shrink-0">
                            {!grouped && <span data-chat-avatar="" aria-hidden="true" className="cp-avatar w-8 h-8 flex items-center justify-center rounded-full border-[3px] text-neutral-700 font-bold" style={{ borderColor: msg.senderColor || '#64748b', '--cp-avatar-color': msg.senderColor || '#64748b' }}>{Array.from(msg.sender?.trim() || '?')[0].toLocaleUpperCase()}</span>}
                        </span>
                        <div className={`min-w-0 max-w-[calc(100%-2.5rem)] ${self ? 'items-end' : 'items-start'} flex flex-col`}>
                            {!grouped && <div className={`cp-meta text-xs text-neutral-500 mb-1 ${self ? 'text-right' : ''}`}>{self ? t('common:you') : msg.sender}{msg.senderSeat !== undefined && <span className="ml-1">· {msg.senderSeat === null ? t('spectator') : `P${msg.senderSeat + 1}`}</span>}<time className="ml-2">{timeLabel}</time></div>}
                            <div className={`border rounded-2xl p-2.5 shadow-sm ${self ? 'bg-blue-50 border-blue-100 text-blue-800 rounded-tr-sm' : 'bg-neutral-50 border-neutral-200 text-neutral-700 rounded-tl-sm'}`}><div className={`${self ? 'text-blue-800' : 'text-neutral-700'} leading-relaxed whitespace-pre-wrap`}>{msg.text}</div></div>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="cp-root relative flex flex-col h-full min-h-0 min-w-0 bg-white/50 backdrop-blur-md" data-chat-unread={unreadCount || undefined}>
            <div className="cp-controls shrink-0 px-3 pt-2">
                <div className="cp-filters flex gap-1 p-1 rounded-xl" role="group" aria-label={t('filterLabel')}>
                    {[['all', t('all')], ['chat', t('common:gameHub.chat')], ['system', t('system')]].map(([value, label]) => (
                        <button key={value} type="button" data-chat-filter={value} aria-pressed={filter === value} onClick={() => changeFilter(value)}
                            className="min-h-11 min-w-11 flex-1 rounded-lg text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">{label}</button>
                    ))}
                </div>
                <div className="cp-filter-tools flex items-center justify-between gap-1">
                    <span className="cp-meta cp-filter-count text-xs text-neutral-500">{t('recordCount', { visible: visibleCount, total: chatLog.length })}</span>
                    {filter !== 'chat' && <button type="button" data-chat-fold-toggle="" aria-pressed={folded} aria-label={t(folded ? 'unfoldLabel' : 'foldLabel')} title={t(folded ? 'unfoldLabel' : 'foldLabel')}
                        onClick={() => { rememberScroll({ currentTarget: containerRef.current }); changeDisplay({ folded: !folded, expanded: [] }); }}
                        className="cp-fold-toggle min-h-11 min-w-11 text-xs inline-flex items-center justify-center gap-1">
                        <span className="cp-fold-icon">{folded ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}</span>
                        <span className="cp-fold-label">{t(folded ? 'unfold' : 'fold')}</span>
                    </button>}
                </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto mb-3 p-3" style={{ overflowAnchor: 'none', overscrollBehavior: 'contain' }} ref={containerRef} onScroll={rememberScroll} data-chat-scroll="" tabIndex={0} aria-label={t('history')}>
                {visibleCount === 0 && (
                    <div className="h-full flex items-center justify-center text-xs text-neutral-400 text-center">{t(chatLog.length ? 'filteredEmpty' : 'empty')}</div>
                )}
                {chatLog[0]?.historyTruncated && <p className="cp-meta text-center text-xs text-neutral-500 mb-3">{t('truncated')}</p>}
                {entries.map(({ indices, divider }) => {
                    if (indices.length === 1) return renderMessage(indices[0], divider);
                    const first = chatLog[indices[0]], last = chatLog[indices.at(-1)];
                    const key = first.id ?? indices[0];
                    const open = expanded.includes(key);
                    return (
                        <div key={key} className="mt-3 min-w-0">
                            {divider && <ChatDate message={first} />}
                            <details data-chat-fold="" className="cp-fold border border-blue-200 rounded-xl bg-blue-50/30 overflow-hidden" open={open}
                                onToggle={event => {
                                    const isOpen = event.currentTarget.open;
                                    const current = displayStore.current.preferences.expanded;
                                    if (!event.currentTarget.isConnected || current.includes(key) === isOpen) return;
                                    const next = current.filter(id => id !== key && chatLog.some((msg, index) => (msg.id ?? index) === id));
                                    changeDisplay({ expanded: isOpen ? [...next, key] : next });
                                }}>
                                <summary data-chat-entry={open ? undefined : key} className="cp-fold-summary min-h-11 p-3 flex items-center justify-between gap-2 cursor-pointer"
                                    onClick={() => rememberScroll({ currentTarget: containerRef.current })}>
                                    <span className="min-w-0"><span className="block text-sm font-semibold">{t('grouped', { count: indices.length })}</span><time className="cp-meta block mt-1 text-xs text-neutral-500">{formatTime(first.time)}–{formatTime(last.time)}</time></span>
                                    <span className="shrink-0 text-xs">{t(open ? 'collapse' : 'expand')}</span>
                                </summary>
                                <div className="px-2 pb-2">{indices.map(index => renderMessage(index))}</div>
                            </details>
                        </div>
                    );
                })}
            </div>
            {unreadCount > 0 && (
                <button type="button" data-chat-jump="" aria-label={jumpLabel} onClick={() => jumpToLatest()} className="cp-jump self-center shrink-0 min-h-11 px-4 mb-2 rounded-full border border-blue-200 bg-blue-50 text-blue-700 text-sm focus-visible:outline-2 focus-visible:outline-offset-2">
                    <span className="cp-jump-label">{jumpLabel}</span><span className="cp-jump-count" aria-hidden="true">{unreadCount} ↓</span>
                </button>
            )}
            <div className="p-4 pt-1 border-t border-neutral-100/60 min-h-0 flex flex-col">
                <div className="flex items-end gap-2 min-h-[46px]">
                    <textarea
                        ref={inputRef}
                        aria-label={t('composer')}
                        aria-describedby={showLimit || sending || failed ? feedbackId : undefined}
                        aria-invalid={tooLong || undefined}
                        readOnly={sending}
                        maxLength={1000}
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing && !e.isComposing && e.keyCode !== 229 && !e.ctrlKey && !e.altKey && !e.metaKey) {
                                e.preventDefault();
                                sendChat(e);
                            }
                        }}
                        placeholder={t('placeholder')}
                        rows={1}
                        style={{ height: '44px', maxHeight: 'min(100px, 100%)', fontSize: '16px' }}
                        className="cp-input min-w-0 min-h-11 flex-1 px-3 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm resize-none overflow-y-auto"
                    />
                    <button
                        onClick={sendChat}
                        disabled={!chatInput.trim() || tooLong || sending}
                        aria-label={t(sending ? 'sendingLabel' : failed ? 'retry' : 'send')}
                        className="min-h-11 min-w-11 p-2.5 inline-flex items-center justify-center bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {sending ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" /> : failed ? <RotateCcw size={18} /> : <Send size={18} />}
                    </button>
                </div>
                {(showLimit || sending || failed) && (
                    <div id={feedbackId} role="status" aria-live="polite" className="mt-2 space-y-1 text-xs leading-relaxed shrink-0">
                        {showLimit && <p className={tooLong ? 'text-red-700' : 'text-neutral-500'}>{t('characterCount', { count: characterCount, limit: CHAT_MAX_CHARACTERS })}{tooLong && <> · {t('overLimit', { count: characterCount - CHAT_MAX_CHARACTERS })}</>}</p>}
                        {sending && <p className="text-neutral-500">{t('sending')}</p>}
                        {failed && <p className="text-red-700">{failureText}</p>}
                    </div>
                )}
            </div>
        </div>
    );
}
