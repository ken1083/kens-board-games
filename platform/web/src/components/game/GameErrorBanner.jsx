import { AlertTriangle } from 'lucide-react';

export function GameErrorBanner({ errorMsg }) {
    if (!errorMsg) return null;
    return (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-neutral-900 border border-neutral-700 shadow-2xl text-white px-6 py-3 rounded-[2rem] font-bold animate-in slide-in-from-top-4 fade-in duration-300">
            <AlertTriangle className="text-red-400 shrink-0" size={20} />
            <span>{errorMsg}</span>
        </div>
    );
}
