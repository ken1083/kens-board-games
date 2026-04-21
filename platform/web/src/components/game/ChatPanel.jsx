import { useState } from 'react';
import { Send } from 'lucide-react';

export function ChatPanel({ chatLog, chatContainerRef, onSendChat }) {
    const [chatInput, setChatInput] = useState('');

    const sendChat = (e) => {
        e.preventDefault();
        if (chatInput.trim()) {
            onSendChat(chatInput);
            setChatInput('');
        }
    };

    return (
        <div className="flex flex-col h-full bg-white/50 backdrop-blur-md">
            <div className="flex-1 overflow-y-auto mb-3 space-y-3 p-4" ref={chatContainerRef}>
                {chatLog.length === 0 && (
                    <div className="h-full flex items-center justify-center text-xs text-neutral-400 text-center">暂无通讯</div>
                )}
                {chatLog.map((msg, i) => (
                    <div key={i} className="text-sm">
                        {msg.isSystem ? (
                            <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 my-1.5 text-start shadow-sm flex gap-1">
                                <span className="text-blue-600 font-extrabold text-xs whitespace-nowrap mt-0.5">{msg.sender}：</span>
                                <span className="text-blue-800 text-sm font-base leading-relaxed">{msg.text}</span>
                            </div>
                        ) : (
                            <div className="bg-neutral-50 border border-neutral-100 rounded-2xl p-3 shadow-sm">
                                <div className="text-xs font-bold text-neutral-500 mb-1">{msg.sender}</div>
                                <div className="text-neutral-700 text-sm leading-relaxed">{msg.text}</div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <form onSubmit={sendChat} className="flex gap-2 p-4 pt-1 border-t border-neutral-100/60 shrink-0">
                <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="输入消息..." className="flex-1 px-3 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm shadow-sm" />
                <button type="submit" className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-sm transition-colors"><Send size={18} /></button>
            </form>
        </div>
    );
}
