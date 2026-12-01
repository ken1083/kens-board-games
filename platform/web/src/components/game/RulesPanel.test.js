import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LocaleProvider } from '../../core/contexts/LocaleContext.jsx';
import { RulesPanel } from './RulesPanel.jsx';

it('renders the Traditional Chinese empty state without a directory', () => {
    const html = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: 'zh-TW' },
        createElement(RulesPanel)));

    expect(html).toContain('目前沒有規則說明。');
    expect(html).not.toContain('rr-directory');
});

it('renders a safe new-tab rulebook link when a URL is provided', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            brief: 'Rules summary',
            rulebook: {
                label: 'IELLO 2020 English Rulebook (PDF)',
                href: '/assets/for-sale-rulebook.pdf',
            },
        },
    }));

    expect(html).toContain('href="/assets/for-sale-rulebook.pdf"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('IELLO 2020 English Rulebook (PDF)');
    expect(html).toContain('若规则书与本站说明不同，以本站说明为准。');
});

it('does not render a rulebook link without a URL', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { brief: 'Rules summary' },
    }));

    expect(html).not.toContain('target="_blank"');
    expect(html).not.toContain('若规则书与本站说明不同，以本站说明为准。');
});

it('connects a chapter directory to unique semantic sections across readers', () => {
    const rules = { sections: [{ title: '退出', body: '本轮 **不能再竞拍**。', list: ['最低房产'], examples: ['出价三张，退回一张。'] }] };
    const html = renderToStaticMarkup(createElement('div', null,
        createElement(RulesPanel, { rules }), createElement(RulesPanel, { rules })));
    const targets = [...html.matchAll(/aria-controls="([^"]+)"/g)].map(match => match[1]);
    expect(targets).toHaveLength(2);
    expect(new Set(targets).size).toBe(2);
    for (const target of targets) expect(html).toContain(`id="${target}"`);
    expect(html).toContain('<h2');
    expect(html).toContain('<strong>不能再竞拍</strong>');
    expect(html).toContain('<ul');
    expect(html).toContain('示例');
    expect(html).toContain('出价三张，退回一张。');
});

it('keeps ranked rules ordered and renders labelled exceptions separately', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            sections: [{ title: '阵型', ordered: true, list: ['同色顺子', '三条'], note: '相同级别再比总和。' }],
        }
    }));
    expect(html).toContain('<ol');
    expect(html).toContain('注意');
    expect(html).toContain('相同级别再比总和。');
});

it('renders repeated notes and examples in their authored callout order', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { sections: [{
            title: '支付税金',
            callouts: [
                { note: '只有**不足额支付**才破产。' },
                { examples: ['应付 5，只有 3 时出局。', '正好有 5 时继续游戏。'] },
                { note: { list: ['红蓝分别计费。', { text: '区域', ordered: true, list: ['同色', '相邻'] }] } },
                { examples: ['新蓝毯不与其他蓝毯相连，算 2 格。<script>不执行</script>'] },
            ],
        }] },
    }));
    const callouts = [...html.matchAll(/<aside class="(rr-note|rr-example)">([\s\S]*?)<\/aside>/g)];
    expect(callouts.map(match => match[1])).toEqual(['rr-note', 'rr-example', 'rr-example', 'rr-note', 'rr-example']);
    expect(callouts[0][2]).toContain('<strong>不足额支付</strong>');
    expect(callouts[1][2]).toContain('应付 5');
    expect(callouts[2][2]).toContain('正好有 5');
    expect(callouts[3][2]).toContain('<ul class="rr-list">');
    expect(callouts[3][2]).toContain('<ol class="rr-list">');
    expect(callouts[4][2]).toContain('&lt;script&gt;不执行&lt;/script&gt;');
});

it('renders note body and unordered bullets with safe emphasis and glyphs', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            sections: [{
                title: '库存', note: {
                    body: '库存**不足** {{wood}}。',
                    list: ['<script>alert(1)</script>', '保留**资源**。'],
                }
            }],
        }
    }));
    const note = html.match(/<aside class="rr-note">([\s\S]*?)<\/aside>/)[1];
    expect(note).toContain('<strong>不足</strong>');
    expect(note).toContain('data-res-glyph="wood-logs"');
    expect(note).toContain('<ul class="rr-list">');
    expect(note).toContain('<strong>资源</strong>');
    expect(note).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(note).not.toContain('<script>');
});

it('uses one collapsed directory for chapter navigation without a duplicate select', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            sections: [{ label: '建造', title: '路 / 村 / 城' }, { label: '胜利', title: '目标分' }],
        }
    }));
    expect(html).not.toContain('<select');
    expect(html).not.toContain('<details class="rr-directory" open');
    expect(html).toContain('建造');
    expect(html).toContain('胜利');
    expect(html).toMatch(/规则目录\s*<span>2<\/span>/);
    expect(html).not.toContain('2 章');
});

it('restores an expanded directory when its owner remounts the reader', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { sections: [{ title: '建造' }] },
        directoryOpen: true,
    }));
    expect(html).toContain('<details class="rr-directory" open="">');
});

it('restores the selected card independently of keyboard focus', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { sections: [{ title: '建造' }, { title: '胜利' }] },
        selectedChapter: 1,
    }));
    expect(html.match(/data-selected="true"/g)).toHaveLength(1);
    expect(html).toMatch(/data-selected="true"[^>]*aria-labelledby/);
    expect(html).toContain('aria-current="location"');
});

it('note with only 2 ordered lists without body', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            sections: [
                {
                    title: '银行库存',
                    note: {
                        ordered: true,
                        list: [
                            'RES: 19',
                            'DEV: 25',
                        ]
                    }
                }]
        }
    }));
    expect(html).toContain('<ol')
    expect(html).toContain('RES: 19')
    expect(html).toContain('DEV: 25')
})
