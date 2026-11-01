import React, { createContext, useContext, useState, useCallback, useRef, useReducer, useEffect, useMemo } from 'react';
import Dialog from '../../components/Dialog';
import { toastReducer } from './toastState.js';

const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [toasts, dispatchToast] = useReducer(toastReducer, []);
  const [confirmState, setConfirmState] = useState(null);
  const [noticeHost, setNoticeHost] = useState(null);
  const nextToastId = useRef(0);

  const showToast = useCallback((message, type = 'info') => {
    dispatchToast({ type: 'show', toast: { id: ++nextToastId.current, message, type }, now: Date.now() });
  }, []);

  useEffect(() => {
    // Absolute deadlines preserve each toast's remaining time when the stack changes.
    const timers = toasts.map(toast => setTimeout(() => {
      dispatchToast({ type: 'expire', id: toast.id, expiresAt: toast.expiresAt });
    }, Math.max(0, toast.expiresAt - Date.now())));
    return () => timers.forEach(clearTimeout);
  }, [toasts]);

  const confirm = useCallback((message) => {
    return new Promise((resolve) => {
      setConfirmState({
        message,
        resolve: (value) => {
          setConfirmState(null);
          resolve(value);
        }
      });
    });
  }, []);

  const handleDismissToast = useCallback((id) => {
    dispatchToast({ type: 'dismiss', id });
  }, []);
  const contextValue = useMemo(() => ({ showToast, confirm, noticeHost }), [showToast, confirm, noticeHost]);

  return (
    <DialogContext.Provider value={contextValue}>
      {children}
      <Dialog
        toasts={toasts}
        noticeHostRef={setNoticeHost}
        confirmState={confirmState}
        onDismissToast={handleDismissToast}
        onConfirm={() => confirmState?.resolve(true)}
        onCancel={() => confirmState?.resolve(false)}
      />
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
}
