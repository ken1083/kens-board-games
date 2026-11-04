import { describe, expect, it } from 'vitest';
import { toastReducer } from './toastState.js';

const show = (state, id, message, type = 'info', now = 0) =>
    toastReducer(state, { type: 'show', toast: { id, message, type }, now });

describe('global toast admission and expiry', () => {
    it('keeps rapid notifications with independent five-second deadlines', () => {
        let state = show([], 1, '房间已创建');
        state = show(state, 2, '复制失败', 'error', 2000);
        expect(state.map(toast => [toast.id, toast.expiresAt])).toEqual([[1, 5000], [2, 7000]]);
    });

    it('caps rapid ordinary notifications at three by replacing the oldest', () => {
        let state = show([], 1, '提示 A');
        state = show(state, 2, '提示 B', 'info', 1000);
        state = show(state, 3, '提示 C', 'success', 2000);
        state = show(state, 4, '提示 D', 'warning', 3000);
        expect(state.map(toast => toast.message)).toEqual(['提示 B', '提示 C', '提示 D']);
    });

    it('replaces the oldest notification regardless of its type', () => {
        let state = show([], 1, '错误', 'error');
        state = show(state, 2, '普通提示', 'info', 1000);
        state = show(state, 3, '新提示', 'success', 2000);
        state = show(state, 4, '警告', 'warning', 3000);
        expect(state.map(toast => toast.id)).toEqual([2, 3, 4]);
    });

    it('uses last occurrence time to choose the oldest replaceable notification', () => {
        let state = show([], 1, 'A');
        state = show(state, 2, 'B', 'info', 1000);
        state = show(state, 3, 'A', 'info', 2000);
        state = show(state, 4, 'C', 'warning', 3000);
        state = show(state, 5, 'D', 'success', 4000);
        expect(state.map(toast => toast.message)).toEqual(['A', 'C', 'D']);
    });

    it('does not block an ordinary notification behind errors', () => {
        let state = show(show([], 1, '错误 A', 'error'), 2, '错误 B', 'error', 1000);
        state = show(state, 3, '错误 C', 'error', 2000);
        state = show(state, 4, '普通提示', 'info', 3000);
        expect(state.map(toast => [toast.id, toast.message])).toEqual([
            [2, '错误 B'],
            [3, '错误 C'],
            [4, '普通提示'],
        ]);
    });

    it('admits a new error by replacing the oldest when all slots contain errors', () => {
        let state = show(show([], 1, '错误 A', 'error'), 2, '错误 B', 'error', 1000);
        state = show(state, 3, '错误 C', 'error', 2000);
        state = show(state, 4, '错误 D', 'error', 3000);
        expect(state.map(toast => toast.id)).toEqual([2, 3, 4]);
    });

    it('merges duplicate text in place and renews its deadline without a new ID', () => {
        const first = show([], 1, '复制失败', 'error');
        const state = show(first, 2, '复制失败', 'error', 4000);
        expect(state).toEqual([{ id: 1, message: '复制失败', type: 'error', expiresAt: 9000 }]);
        expect(first[0].expiresAt).toBe(5000);
    });

    it('deduplicates P04 message descriptors independently of their rendered language', () => {
        const message = roomCode => ({ key: 'menu:room.createdMissing', params: { roomCode } });
        let state = show([], 1, message('AB12'));
        state = show(state, 2, message('AB12'), 'info', 1000);
        expect(state).toHaveLength(1);
        expect(state[0]).toMatchObject({ id: 1, expiresAt: 6000 });
        state = show(state, 3, message('CD34'), 'info', 2000);
        expect(state.map(toast => toast.id)).toEqual([1, 3]);
    });

    it('keeps distinct messages separate even when they share the error type', () => {
        let state = show([], 1, '当前不是你的回合', 'error');
        state = show(state, 2, '筹码总额不足', 'error', 1000);
        expect(state.map(toast => [toast.message, toast.type])).toEqual([
            ['当前不是你的回合', 'error'],
            ['筹码总额不足', 'error'],
        ]);
    });

    it('upgrades duplicate ordinary text to an error and never downgrades that error', () => {
        let state = show([], 1, '操作未完成');
        state = show(state, 2, '操作未完成', 'error', 1000);
        state = show(state, 3, '操作未完成', 'info', 2000);
        expect(state).toEqual([{ id: 1, message: '操作未完成', type: 'error', expiresAt: 7000 }]);
    });

    it('dismisses only the chosen notification', () => {
        const state = show(show([], 1, 'A'), 2, 'B');
        expect(toastReducer(state, { type: 'dismiss', id: 1 }).map(toast => toast.id)).toEqual([2]);
    });

    it('ignores a queued expiry callback from before a duplicate was renewed', () => {
        const state = show(show([], 1, 'A'), 2, 'A', 'info', 4000);
        expect(toastReducer(state, { type: 'expire', id: 1, expiresAt: 5000 })).toEqual(state);
        expect(toastReducer(state, { type: 'expire', id: 1, expiresAt: 9000 })).toEqual([]);
    });

    it('drops expired errors before admitting a new notification after timer throttling', () => {
        const state = show(show([], 1, '错误 A', 'error'), 2, '错误 B', 'error');
        expect(show(state, 3, '已重新连接', 'info', 6000)).toEqual([
            { id: 3, message: '已重新连接', type: 'info', expiresAt: 11000 },
        ]);
    });
});
