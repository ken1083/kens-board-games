import { afterEach, expect, it, vi } from 'vitest';

const lifecycle = vi.hoisted(() => ({ cleanup: null }));
vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useRef: value => ({ current: value }),
    useEffect: effect => { lifecycle.cleanup = effect(); },
}));
import { EndGamePlayerName } from './EndGameStats.jsx';

afterEach(() => {
    lifecycle.cleanup?.();
    vi.useRealTimers();
});

it('keeps the scrollbar visible until 800ms after the latest scroll', () => {
    vi.useFakeTimers();
    const { props } = EndGamePlayerName({ name: 'Long player name', label: '玩家名称' });
    const node = { dataset: {} };
    props.onScroll({ currentTarget: node });
    expect(node.dataset.scrolling).toBe('true');
    vi.advanceTimersByTime(600);
    props.onScroll({ currentTarget: node });
    vi.advanceTimersByTime(799);
    expect(node.dataset.scrolling).toBe('true');
    vi.advanceTimersByTime(1);
    expect(node.dataset.scrolling).toBeUndefined();
});

it('cancels a pending hide when a name unmounts or its tab closes', () => {
    vi.useFakeTimers();
    const { props } = EndGamePlayerName({ name: 'Long player name' });
    props.onScroll({ currentTarget: { dataset: {} } });
    expect(vi.getTimerCount()).toBe(1);
    lifecycle.cleanup();
    expect(vi.getTimerCount()).toBe(0);
});
