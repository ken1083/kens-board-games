export const TOAST_DURATION_MS = 5000;
export const TOAST_MAX_NUM = 3;

function sameMessage(first, second) {
  return first === second || (typeof first?.key === 'string' && typeof second?.key === 'string'
    && first.key === second.key && JSON.stringify(first.params) === JSON.stringify(second.params));
}

export function toastReducer(toasts, action) {
  if (action.type === 'dismiss') return toasts.filter(toast => toast.id !== action.id);
  if (action.type === 'expire') {
    return toasts.filter(toast => toast.id !== action.id || toast.expiresAt !== action.expiresAt);
  }
  if (action.type !== 'show') return toasts;

  const active = toasts.filter(toast => toast.expiresAt > action.now);
  const incoming = { ...action.toast, expiresAt: action.now + TOAST_DURATION_MS };
  const duplicate = active.find(toast => sameMessage(toast.message, incoming.message));
  if (duplicate) {
    return active.map(toast => toast.id === duplicate.id ? {
      ...incoming, id: toast.id, type: toast.type === 'error' ? 'error' : incoming.type,
    } : toast);
  }
  if (active.length < TOAST_MAX_NUM) return [...active, incoming];

  const oldest = active.reduce((first, toast) => toast.expiresAt < first.expiresAt ? toast : first);
  return [...active.filter(toast => toast.id !== oldest.id), incoming];
}
