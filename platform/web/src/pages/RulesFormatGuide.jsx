import { Link } from 'react-router';
import { RulesContent } from '../components/game/RulesContent.jsx';
import rulebookUrl from '@games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf?url';

const examples = [
    ['简介 · brief', { brief: '玩家收集资源、修建道路和城镇，争取率先达到目标分。' }],
    ['正文 · body', { sections: [{ title: '普通段落', body: '每回合先掷骰，结算资源，再进行交易和建造。' }] }],
    ['标题与标签 · title / label', { sections: [{ label: '回合流程', title: '掷骰 → 产出 → 自由行动' }] }],
    ['章节图标 · emoji', { sections: [{ emoji: '🎲', title: '掷骰' }] }],
    ['局部加粗 · RulesText', { sections: [{ title: '强调限制', body: '胜利点**仅在自己回合内检查**。' }] }],
    ['行内图标 · InlineGlyph', { sections: [{ title: '建造成本', body: '道路消耗 **1 {{wood}} + 1 {{brick}}**。' }] }],
    ['无序列表 · list / ul', { sections: [{ title: '可选行动', list: ['与其他玩家交易。', '建造道路或村庄。'] }] }],
    ['有序列表 · ordered / ol', { sections: [{ title: '回合顺序', ordered: true, list: ['掷骰。', '结算资源。', '进行自由行动。'] }] }],
    ['嵌套列表 · text / list / ordered', { sections: [{ title: '行动分类', list: [
        { text: '建造道路', ordered: true, list: ['支付 1 {{wood}} 和 1 {{brick}}。', '放置道路。'] },
        { text: '其他行动', list: ['交易资源。', '购买发展卡。'] },
    ] }] }],
    ['注意事项 · note', { sections: [
        { title: '使用发展卡', note: '本回合刚购买的行动卡，**不能立即使用**。' },
        { title: '注意事项列表', note: { body: '以下为格式示例：', list: [
            '**无序条目**可以包含 {{wood}} 图标。',
            { text: '嵌套流程', ordered: true, list: ['第一步。', '第二步。'] },
        ] } },
        { title: '只有编号列表', note: { ordered: true, list: ['确认资源。', '完成操作。'] } },
    ] }],
    ['示例 · examples', { sections: [{ title: '胜利点示例', examples: ['2 个村庄和 1 个城市合计 4 VP：2 × 1 + 1 × 2 = **4 VP**。'] }] }],
    ['原文 PDF · rulebook', { rulebook: { href: rulebookUrl, label: 'For Sale · IELLO 2020 英文规则书' } }],
    ['来源 · source', { source: '展示用来源文本：Catan，由 Klaus Teuber 设计。' }],
    ['交错注意与示例 · callouts', { sections: [{ title: '支付税金', callouts: [
        { note: '只有不足额支付才破产。' },
        { examples: ['应付 5，正好有 5 时仍继续游戏。'] },
        { note: { list: ['两种颜色分别计算区域。'] } },
        { examples: ['新蓝毯不连接其他蓝毯，算 2 格。'] },
    ] }] }],
];

export default function RulesFormatGuide() {
    return <main className="min-h-screen bg-slate-100 p-4 text-slate-950 dark:bg-slate-950 dark:text-slate-50 sm:p-8">
        <div className="mx-auto max-w-5xl">
            <Link to="/dev-ui/rules" className="inline-flex min-h-11 items-center text-sm underline">← 返回规则原型</Link>
            <h1 className="mt-3 text-2xl font-bold">规则格式示例</h1>
            <p className="my-4 text-sm leading-7">每项包含数据写法与正式 RulesContent 的渲染效果。正文保持 15px；示例用于展示格式，不是一份完整游戏规则。</p>
            {examples.map(([title, rules]) => <section key={title} className="mb-6 overflow-hidden rounded-xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
                <h2 className="border-b border-slate-200 p-4 text-base font-semibold dark:border-slate-700">{title}</h2>
                <div className="grid min-w-0 md:grid-cols-2">
                    <div className="min-w-0 p-4"><p className="mb-2 text-xs text-slate-500 dark:text-slate-400">rules 数据</p>
                        <pre className="overflow-x-auto text-xs leading-6"><code>{JSON.stringify(rules, null, 2)}</code></pre></div>
                    <div className="rules-reader min-w-0 p-4" aria-label={`${title}渲染效果`}><RulesContent rules={rules} /></div>
                </div>
            </section>)}
            <p className="text-sm leading-7">支持 **重点** 和已注册的 {'{{glyph}}'}；不解析完整 Markdown、HTML、斜体、删除线或表格。文字高亮、搜索和字号选择仍只在原型中提供。</p>
        </div>
    </main>;
}
