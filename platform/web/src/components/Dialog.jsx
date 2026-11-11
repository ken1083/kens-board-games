import React, { useEffect, useState } from 'react';
import { useCopy } from '../i18n/useCopy.js';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../lib/utils';
import './topNotices.css';

function Toast({ toast, onDismiss }) {
  const t = useCopy();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const icons = {
    success: <CheckCircle className="text-emerald-500" size={20} />,
    error: <AlertCircle className="text-red-500" size={20} />,
    warning: <AlertTriangle className="text-amber-500" size={20} />,
    info: <Info className="text-blue-500" size={20} />,
  };
  const backgrounds = {
    success: 'bg-emerald-50 border-emerald-100',
    error: 'bg-red-50 border-red-100',
    warning: 'bg-amber-50 border-amber-100',
    info: 'bg-blue-50 border-blue-100',
  };

  return (
    <div role="group" data-toast-type={toast.type}
      className={cn(
        'pointer-events-auto flex w-full items-center gap-2 rounded-2xl border px-3 py-2 shadow-xl backdrop-blur-md transition-all duration-200 motion-reduce:transition-none',
        backgrounds[toast.type] || backgrounds.info,
        visible ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0 pointer-events-none'
      )}>
      <span className="shrink-0" aria-hidden="true">{icons[toast.type] || icons.info}</span>
      <p className="min-w-0 flex-1 break-words text-sm font-bold text-neutral-800 [overflow-wrap:anywhere]">{toast.message}</p>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label={t('common:notifications.dismiss', { message: toast.message })}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-black/5 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function Dialog({ toasts = [], noticeHostRef, confirmState, onDismissToast, onConfirm, onCancel }) {
  const t = useCopy();
  const localizedToasts = toasts.map(toast => ({ ...toast, message: typeof toast.message?.key === 'string'
    ? t(toast.message.key, toast.message.params) : toast.message }));
  const [modalVisible, setModalVisible] = useState(false);

  // 可见性必须比 confirmState 晚一帧再翻转：元素先以"隐藏"样式挂载，
  // 下一帧再切到"可见"，CSS transition 才有动画起点。用 rAF 延迟 setState
  // （effect 内同步 setState 会触发级联渲染，被 lint 禁止；动画本来也需要
  // 这个跨帧间隔）。
  useEffect(() => {
    const id = requestAnimationFrame(() => setModalVisible(!!confirmState));
    return () => cancelAnimationFrame(id);
  }, [confirmState]);

  // Confirm Modal Component
  const renderModal = () => {
    if (!confirmState) return null;
    const { message } = confirmState;
    const prompt = typeof message?.key === 'string' ? t(message.key, message.params) : message;

    return (
      <div className={cn(
        "fixed inset-0 z-[10000] flex items-center justify-center p-4 transition-all duration-300",
        modalVisible ? "opacity-100" : "opacity-0 pointer-events-none"
      )}>
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
          onClick={onCancel}
        />

        {/* Modal Card */}
        <div role="dialog" aria-modal="true" aria-label={prompt} className={cn(
          "relative bg-white w-full max-w-sm rounded-[2rem] shadow-2xl p-8 transform transition-all duration-300",
          modalVisible ? "scale-100 translate-y-0" : "scale-95 translate-y-4"
        )}>
          <div className="flex flex-col items-center text-center">
            <p className="text-neutral-900 font-medium leading-relaxed mb-8">
              {prompt}
            </p>

            <div className="flex flex-col w-full gap-3">
              <button
                onClick={onConfirm}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-lg transition-all shadow-lg shadow-blue-600/20 active:scale-95"
              >
                {t('common:confirm')}
              </button>
              <button
                onClick={onCancel}
                className="w-full py-4 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 rounded-2xl font-bold text-lg transition-all active:scale-95"
              >
                {t('common:cancel')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Keep one polite, text-only region mounted; removals and renewals stay quiet. */}
      <div role="log" aria-label={t('common:notifications.announcements')} aria-live="polite" aria-relevant="additions" aria-atomic="false" className="sr-only">
        {localizedToasts.map(toast => <p key={toast.id}>{toast.message}</p>)}
      </div>
      <div role="region" aria-label={t('common:notifications.viewport')} tabIndex={0} className="top-notice-viewport">
        <div ref={noticeHostRef} className="contents" />
        {toasts.length > 0 && (
          <section aria-label={t('common:notifications.list')} className="flex shrink-0 flex-col gap-2">
            {localizedToasts.map(toast => <Toast key={toast.id} toast={toast} onDismiss={onDismissToast} />)}
          </section>
        )}
      </div>
      {renderModal()}
    </>
  );
}
