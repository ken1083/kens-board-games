import { useTranslation } from 'react-i18next';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { i18n } from './runtime.js';

export function useCopy(namespace = 'common') {
    const { locale } = useLocale();
    // LocaleContext is the preference owner; fixed lng avoids a second language state.
    return useTranslation(namespace, { i18n, lng: locale }).t;
}
