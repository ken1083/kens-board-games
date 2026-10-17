import { expect, it, vi } from 'vitest';
vi.mock('react', () => ({ useLayoutEffect: vi.fn(), useRef: value => ({ current: value }) }));
import { RankingDialog } from './RankingDialog.jsx';

it.each([
    ['backdrop click', true, true, true, 1],
    ['content click', false, false, false, 0],
    ['content to backdrop drag', false, true, true, 0],
    ['backdrop to content drag', true, false, true, 0],
])('%s has the correct dismissal behavior', (_case, downOutside, upOutside, clickOutside, calls) => {
    const onClose = vi.fn();
    const { props } = RankingDialog({ titleId: 'ranking', returnFocusSelector: '.entry', onClose });
    const overlay = {}, content = {};
    const event = outside => ({ currentTarget: overlay, target: outside ? overlay : content });
    props.onPointerDown?.(event(downOutside));
    props.onPointerUp?.(event(upOutside));
    props.onClick(event(clickOutside));
    expect(onClose).toHaveBeenCalledTimes(calls);
});

it('a cancelled pointer gesture cannot dismiss rankings', () => {
    const onClose = vi.fn();
    const { props } = RankingDialog({ titleId: 'ranking', returnFocusSelector: '.entry', onClose });
    const overlay = {};
    const event = { currentTarget: overlay, target: overlay };
    props.onPointerDown?.(event);
    props.onPointerCancel?.();
    props.onClick(event);
    expect(onClose).not.toHaveBeenCalled();
});
