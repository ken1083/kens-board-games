import { RefreshCw, X } from 'lucide-react';

/**
 * InactiveTabOverlay — full-screen overlay shown when the server has
 * superseded this tab's session (SESSION_TAKEOVER). Blocks all underlying
 * UI via fixed positioning + pointer-events. Two recovery actions:
 *   - Refresh this tab → window.location.reload(), which discards the
 *     isInactiveTab flag and re-emits REJOIN_ROOM, making THIS tab the
 *     new active one (the previously-active tab becomes inactive).
 *   - Close this tab → window.close(), which the browser only honors for
 *     script-opened tabs. A fallback hint covers the blocked case.
 */
export default function InactiveTabOverlay() {
  const handleRefresh = () => window.location.reload();
  const handleClose = () => window.close();

  return (
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-neutral-900/70 dark:bg-neutral-950/80 backdrop-blur-sm">
      <div className="max-w-sm mx-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 text-center">
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 mb-3">
          此标签页已停用
        </h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-2">
          您在另一个标签页中打开了相同的房间。该标签页现在是活跃会话。
        </p>
        <p className="text-xs text-neutral-500 dark:text-neutral-500 mb-6">
          刷新本标签页可让此标签页重新成为活跃会话；或关闭此标签页。
        </p>
        <div className="flex flex-col gap-2">
          <button
            onClick={handleRefresh}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-sm font-bold transition-colors"
          >
            <RefreshCw size={15} /> 刷新本标签页
          </button>
          <button
            onClick={handleClose}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-sm font-bold transition-colors"
          >
            <X size={15} /> 关闭标签页
          </button>
        </div>
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-4">
          如未关闭，请手动关闭此标签页。
        </p>
      </div>
    </div>
  );
}
