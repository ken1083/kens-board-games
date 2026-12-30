import { describe, it, expect } from 'vitest';
import { localizeScenarioText } from './devRegistry.js';

describe('localizeScenarioText', () => {
  const text = { en: 'Road', 'zh-CN': '修路', 'zh-TW': '修路卡' };
  it('returns the requested locale', () => expect(localizeScenarioText(text, 'zh-TW')).toBe('修路卡'));
  it('falls back to zh-CN, then en', () => {
    expect(localizeScenarioText({ en: 'Only en' }, 'zh-TW')).toBe('Only en');
    expect(localizeScenarioText({ 'zh-CN': '简体', en: 'E' }, 'zh-TW')).toBe('简体');
  });
  it('passes legacy strings through', () => expect(localizeScenarioText('Buying: your turn', 'en')).toBe('Buying: your turn'));
  it('returns empty string for missing or empty values', () => {
    expect(localizeScenarioText(undefined, 'en')).toBe('');
    expect(localizeScenarioText({ 'zh-TW': '' }, 'zh-TW')).toBe('');
  });
});
