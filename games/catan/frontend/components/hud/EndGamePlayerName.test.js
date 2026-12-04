import { afterEach, expect, it, vi } from 'vitest';

const lifecycle = vi.hoisted(() => ({ cleanup: null }));
vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useRef: value => ({ current: value }),
    useEffect: effect => { lifecycle.cleanup = effect(); },
    useLayoutEffect: () => {},
    useState: value => [lifecycle.overflow ?? value, () => {}],
}));
vi.mock('@/i18n/useCopy.js', () => ({ useCopy: () => (key, { title } = {}) => `${title}，${key}` }));
import { EndGamePlayerName } from './EndGameStats.jsx';

afterEach(() => {
    lifecycle.cleanup?.();
    lifecycle.overflow = undefined;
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

it('is a keyboard stop described as scrollable only while the name overflows', () => {
    const short = EndGamePlayerName({ name: 'Ann', label: '玩家名称：Ann' }).props;
    expect(short.tabIndex).toBeUndefined();
    expect(short['aria-label']).toBe('玩家名称：Ann');
    lifecycle.overflow = true;
    const long = EndGamePlayerName({ name: 'Long player name', label: '玩家名称：Long' }).props;
    expect(long.tabIndex).toBe(0);
    expect(long['aria-label']).toBe('玩家名称：Long，stats.scrollRegion');
});
