import { describe, expect, it } from 'vitest';
import { workbenchCopy, workbenchText } from './devWorkbenchCopy.js';

describe('workbench copy', () => {
  it('has the same keys in every locale', () => {
    const keys = Object.keys(workbenchCopy.en).sort();
    expect(Object.keys(workbenchCopy['zh-CN']).sort()).toEqual(keys);
    expect(Object.keys(workbenchCopy['zh-TW']).sort()).toEqual(keys);
  });
  it('uses each script only in its own locale', () => {
    const text = locale => Object.values(workbenchCopy[locale]).map(value => (typeof value === 'function' ? value({ title: '' }) : value)).join('');
    expect(text('zh-CN')).not.toMatch(/[視檢觀戰數開關閉場選擇標籤頁]/);
    expect(text('zh-TW')).not.toMatch(/[视检观战数开关闭场选择标签页]/);
  });
  it('fills in counts per locale', () => {
    expect(workbenchText('en', 'count', { shown: 6, total: 155 })).toBe('6 of 155 scenarios');
    expect(workbenchText('zh-TW', 'count', { shown: 6, total: 155 })).toBe('顯示 6 / 155 個場景');
  });
  it('falls back to English for an unknown locale', () => {
    expect(workbenchText('fr', 'title')).toBe('Scenario workbench');
  });
});
