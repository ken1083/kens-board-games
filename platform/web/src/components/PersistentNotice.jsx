import { createPortal } from 'react-dom';
import { useDialog } from '../core/contexts/DialogContext';

export default function PersistentNotice({ children }) {
  const { noticeHost } = useDialog();
  return noticeHost ? createPortal(<div data-persistent-notice className="shrink-0">{children}</div>, noticeHost) : null;
}
