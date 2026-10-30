import { useEffect } from 'react';
import { useDialog } from '../../core/contexts/DialogContext';

export function GameErrorBanner({ errorEvent }) {
    const { showToast } = useDialog();
    const message = errorEvent?.message;
    const revision = errorEvent?.revision;

    useEffect(() => {
        if (message) showToast(message, 'error');
    }, [message, revision, showToast]);

    return null;
}
