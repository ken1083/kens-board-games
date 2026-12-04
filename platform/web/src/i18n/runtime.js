import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, supportedLanguages } from './resources.js';

export function createTranslationInstance() {
    const instance = createInstance();
    instance.use(initReactI18next).init({
        resources: structuredClone(resources),
        lng: 'en',
        fallbackLng: 'en',
        supportedLngs: supportedLanguages,
        load: 'currentOnly',
        ns: ['common', 'lobby', 'menu', 'room', 'settings', 'games', 'shortcuts', 'chat', 'for-sale', 'treasure-hunt', 'marrakech', 'no-thanks', 'high-society', 'battle-line', 'catan'],
        defaultNS: 'common',
        initAsync: false,
        returnNull: false,
        interpolation: { escapeValue: false }, // React escapes the final text.
        react: { useSuspense: false },
    });
    return instance;
}

export const i18n = createTranslationInstance();

export function translate(key, locale = 'en', options = {}) {
    const language = supportedLanguages.includes(locale) ? locale : 'en';
    return i18n.getFixedT(language)(key, options);
}
