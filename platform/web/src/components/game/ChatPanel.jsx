import { useState } from 'react';
import { Send } from 'lucide-react';
import { parseInlineTokens } from './InlineGlyph.jsx';

export function ChatPanel({ chatLog, chatContainerRef, onSendChat }) {
    const [chatInput, setChatInput] = useState('');

    const sendChat = (e) => {
        e.preventDefault();
        if (chatInput.trim()) {
            onSendChat(chatInput);
            setChatInput('');
            // Reset height for the textarea
            const container = e.target.closest('div');
            const textarea = container?.querySelector('textarea');
            if (textarea) {
                textarea.style.height = '42px';
            }
        }
    };

    return (
        <div className="cp-root flex flex-col h-full bg-white/50 backdrop-blur-md">
            <div className="flex-1 overflow-y-auto mb-3 space-y-3 p-4" ref={chatContainerRef}>
                {chatLog.length === 0 && (
                    <div className="h-full flex items-center justify-center text-xs text-neutral-400 text-center">暂无通讯</div>
                )}
                {chatLog.map((msg, i) => (
                    <div key={i} className="text-sm">
                        {msg.isSystem ? (
                            msg.isPrivate ? (
                                // Private system line — only you and the other party
                                // received it. Amber + lock so it's clearly not public.
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 my-1.5 text-start shadow-sm flex gap-1">
                                    <span className="text-amber-600 font-extrabold text-xs whitespace-nowrap mt-0.5">🔒 仅你可见：</span>
                                    <span className="text-amber-800 text-sm font-base leading-relaxed whitespace-pre-wrap">{parseInlineTokens(msg.text)}</span>
                                </div>
                            ) : (
                                <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 my-1.5 text-start shadow-sm flex gap-1">
                                    <span className="text-blue-600 font-extrabold text-xs whitespace-nowrap mt-0.5">{msg.sender}：</span>
                                    <span className="text-blue-800 text-sm font-base leading-relaxed whitespace-pre-wrap">{parseInlineTokens(msg.text)}</span>
                                </div>
                            )
                        ) : (
                            <div className="bg-neutral-50 border border-neutral-100 rounded-2xl p-3 shadow-sm">
                                <div className="text-xs font-bold text-neutral-500 mb-1">{msg.sender}</div>
                                <div className="text-neutral-700 text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <div className="flex items-end gap-2 p-4 pt-1 border-t border-neutral-100/60 shrink-0">
                <textarea
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            sendChat(e);
                        }
                    }}
                    onInput={(e) => {
                        e.target.style.height = 'auto';
                        e.target.style.height = `${Math.min(e.target.scrollHeight, 100)}px`;
                    }}
                    placeholder="输入消息..."
                    rows={1}
                    style={{ height: '42px' }}
                    className="cp-input flex-1 px-3 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm shadow-sm resize-none max-h-[135px] overflow-y-auto transition-[height] duration-200"
                />
                <button
                    onClick={sendChat}
                    aria-label="发送消息"
                    className="min-h-11 min-w-11 p-2.5 inline-flex items-center justify-center bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-sm transition-colors"
                >
                    <Send size={18} />
                </button>
            </div>
        </div>
    );
}
