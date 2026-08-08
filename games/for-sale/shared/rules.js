export const rules = {
    brief: 'For Sale 是一款 3-6 人的两阶段竞拍游戏：先竞拍房产，再秘密出售房产换取支票。',
    rulebook: {
        label: 'IELLO 2020 English Rulebook (PDF)',
        file: 'For-Sale_Rulebook_EN_IELLO_2020.pdf',
    },
    source: 'For Sale 由 Stefan Dorra 设计，初版于 1997 年发行；本项目规则依据 IELLO 2020 英文规则书。',
    sections: [
        {
            emoji: '💵',
            label: '设置',
            title: '准备账单与牌堆',
            body: '所有账单均代表 $1,000。3/4/5/6 人分别获得 28/21/16/14 张账单（四人局：从房产牌堆和支票牌堆各暗移除两张）。',
        },
        {
            emoji: '🏠',
            label: '购买',
            title: '公开竞拍房产',
            body: '每轮翻开与玩家人数相同的房产牌。轮流提高总出价或退出；退出者取得最低房产，并收回向下取整的一半出价。最后留下者支付全部出价、取得最高房产，并在下一轮首先行动。',
        },
        {
            emoji: '🤝',
            label: '出售',
            title: '同时秘密出牌',
            body: '每轮翻开与玩家人数相同的支票牌，每人秘密选择一张房产。全部公开后，最高房产获得最高支票，其余依序配对。',
        },
        {
            emoji: '🏆',
            label: '结算',
            title: '最富有者获胜',
            body: '支票总额加剩余账单为最终财富。平手时剩余账单较多者获胜；仍平手则共享胜利。',
        },
    ],
};
