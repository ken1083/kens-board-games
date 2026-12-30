import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useLayoutEffect } from 'react';
import { CLIENT_EVENTS } from '@shared/events';
import { renderToStaticMarkup } from 'react-dom/server';
vi.mock('../i18n/useCopy.js', async () => {
    const { translate } = await import('../i18n/runtime.js');
    return { useCopy: () => (key, params) => translate(key, harness.locale, params) };
});

const harness = vi.hoisted(() => ({
    locale: 'zh-CN',
    availableGameIds: ['for-sale'],
    gameId: 'for-sale',
    locationState: null,
    callback: null,
    hookIndex: 0,
    states: [],
    refIndex: 0,
    refs: [],
    socket: {
        emit: vi.fn((event, _payload, callback) => {
            if (event === CLIENT_EVENTS.JOIN_OR_CREATE_ROOM) harness.callback = callback;
        }),
        timeout: vi.fn(() => harness.socket),
    },
}));

vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: harness.locale }) }));

vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useEffect: vi.fn(),
    useLayoutEffect: vi.fn(),
    useRef: initial => {
        const index = harness.refIndex++;
        if (!(index in harness.refs)) harness.refs[index] = { current: initial };
        return harness.refs[index];
    },
    useState: initial => {
        const index = harness.hookIndex++;
        if (!(index in harness.states)) {
            harness.states[index] = typeof initial === 'function' ? initial() : initial;
        }
        return [harness.states[index], value => {
            harness.states[index] = typeof value === 'function'
                ? value(harness.states[index])
                : value;
        }];
    },
}));
vi.mock('../core/services/socket', () => ({ SOCKET_ACK_TIMEOUT_MS: 8_000, socket: harness.socket }));
vi.mock('react-router', () => ({ useNavigate: () => vi.fn(), useParams: () => ({ gameId: harness.gameId }), useLocation: () => ({ state: harness.locationState }) }));
vi.mock('@shared/game-registry', () => ({
    getEnabledGames: () => [{
        id: 'for-sale',
        icon: 'house',
        name_ch: 'For Sale',
        name_en: 'For Sale',
        rules: {
            brief: 'Rules summary',
            rulebook: {
                label: 'IELLO 2020 English Rulebook (PDF)',
                href: 'https://iellogames.com/wp-content/uploads/2020/07/For-Sale_Rulebook_EN_V2.pdf',
            },
            sections: [{ emoji: 'book', label: 'Rules', title: 'How to play', body: 'Play.' }],
        },
    }, {
        id: 'no-thanks',
        icon: 'hand',
        name_ch: '不了，谢谢！',
        name_en: 'No Thanks!',
        rules: {
            brief: 'Rules summary',
            rulebook: {
                label: 'AMIGO 2024 English Rulebook (PDF · 含特殊牌扩展；本项目仅基础游戏)',
                href: 'https://blog.amigo-spiele.de/content/ap/rule/02455-GB-AmigoRule.pdf',
            },
            sections: [{ emoji: 'book', label: 'Rules', title: 'How to play', body: 'Play.' }],
        },
    }],
}));
vi.mock('../core/contexts/RoomContext', () => ({
    useRoom: () => ({ getActiveRoomsByGame: () => [], updateActiveRoom: vi.fn(), availableGameIds: harness.availableGameIds }),
}));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: vi.fn() }) }));
vi.mock('../components/SettingsButton.jsx', () => ({ default: () => null }));
vi.mock('../components/game/InlineGlyph', () => ({ parseInlineTokens: value => value }));
vi.mock('lucide-react', () => ({
    ArrowLeft: () => null, ArrowRight: () => null, BookOpen: () => null, ChevronDown: () => null,
    ChevronUp: () => null, Hash: () => null, Info: () => null, User: () => null,
}));

import GameMenu from './GameMenu.jsx';

function renderMenu() {
    harness.hookIndex = 0;
    harness.refIndex = 0;
    return GameMenu();
}

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

beforeEach(() => {
    harness.locale = 'zh-CN';
    harness.availableGameIds = ['for-sale'];
    harness.gameId = 'for-sale';
    harness.locationState = null;
    harness.callback = null;
    harness.hookIndex = 0;
    harness.states = [];
    harness.refs = [];
    vi.stubGlobal('window', { scrollY: 0, scrollTo: vi.fn() });
    vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

test.each([
    ['zh-CN', '地产达人'],
    ['zh-TW', '地產達人'],
])('renders only the localized game title in both menu layouts for %s', (locale, title) => {
    harness.locale = locale;
    const menu = renderMenu();

    expect(findAll(menu, node => node.type === 'h1').map(node => node.props.children)).toEqual([title, title]);
    expect(findAll(menu, node => node.type === 'p' && node.props.children === 'For Sale')).toHaveLength(0);
});

test('connects each responsive input to its own visible hint outside the label', () => {
    harness.locale = 'en';
    const tree = renderMenu();
    const forms = findAll(tree, node => node.type === 'form');
    const hintIds = [];
    expect(forms).toHaveLength(2);
    for (const form of forms) {
        const inputs = findAll(form, node => node.type === 'input');
        expect(inputs.map(input => input.props.placeholder)).toEqual(['e.g. Mira', 'e.g. A0B8']);
        inputs.forEach((input, index) => {
            const hintId = input.props['aria-describedby'];
            expect(hintId).toBeTruthy();
            hintIds.push(hintId);
            const hints = findAll(form, node => node.props?.id === hintId);
            expect(hints).toHaveLength(1);
            expect(hints[0].props.children).toBe(index === 0
                ? 'Random nickname if blank' : 'Create a new room if blank');
            const label = findAll(form, node => node.type === 'label'
                && findAll(node, child => child === input).length > 0);
            expect(label).toHaveLength(1);
            expect(findAll(label[0], node => node.props?.id === hintId)).toHaveLength(0);
        });
    }
    expect(new Set(hintIds).size).toBe(4);
});

test('associates each Traditional Chinese room-code input with its blank-field hint', () => {
    harness.locale = 'zh-TW';
    const tree = renderMenu();
    const inputs = findAll(tree, node => node.type === 'input' && node.props.maxLength === 4);
    expect(inputs).toHaveLength(2);
    for (const input of inputs) {
        const hintId = input.props['aria-describedby'];
        const hints = findAll(tree, node => node.props?.id === hintId);
        expect(hints).toHaveLength(1);
        expect(hints[0].props.children).toBe('不填則建立新房間');
    }
});

test('fills the room code from a refused room link but waits for the player to submit', () => {
    harness.locationState = { roomCode: 'AB01' };
    const tree = renderMenu();
    const inputs = findAll(tree, node => node.type === 'input' && node.props.maxLength === 4);
    expect(inputs.map(input => input.props.value)).toEqual(['AB01', 'AB01']);
    expect(harness.socket.emit).not.toHaveBeenCalled();

    findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    expect(harness.socket.emit).toHaveBeenCalledExactlyOnceWith(CLIENT_EVENTS.JOIN_OR_CREATE_ROOM,
        { roomId: 'AB01', playerName: '', gameType: 'for-sale' }, expect.any(Function));
});

function stubStorage(initial) {
    const saved = new Map(Object.entries(initial));
    window.localStorage = {
        getItem: key => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
        removeItem: key => saved.delete(key),
    };
    return saved;
}

const nicknames = tree => findAll(tree, node => node.type === 'input' && node.props.maxLength === 15);
const submit = tree => findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });

test('fills in the last nickname and remembers the one submitted', () => {
    const saved = stubStorage({ 'boardgames.nickname': 'Mira' });
    expect(nicknames(renderMenu()).map(input => input.props.value)).toEqual(['Mira', 'Mira']);

    nicknames(renderMenu())[0].props.onChange({ target: { value: ' June ' } });
    submit(renderMenu());
    expect(harness.socket.emit.mock.calls[0][1].playerName).toBe('June');
    expect(saved.get('boardgames.nickname')).toBe('June');
});

test('forgets the nickname when it is submitted blank', () => {
    const saved = stubStorage({ 'boardgames.nickname': 'Mira' });
    nicknames(renderMenu())[0].props.onChange({ target: { value: '  ' } });
    submit(renderMenu());
    expect(harness.socket.emit.mock.calls[0][1].playerName).toBe('');
    expect(saved.has('boardgames.nickname')).toBe(false);
});

test('still joins with the typed nickname when browser storage is blocked', () => {
    const blocked = () => { throw new Error('SecurityError'); };
    window.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    nicknames(renderMenu())[0].props.onChange({ target: { value: 'Mira' } });
    submit(renderMenu());
    expect(harness.socket.emit.mock.calls[0][1].playerName).toBe('Mira');
});

test.each([[null], [[]]])('does not submit an unavailable or pending game: %s', ids => {
    harness.availableGameIds = ids;
    const tree = renderMenu();
    const form = findAll(tree, element => element.type === 'form')[0];
    const submit = findAll(tree, element => element.type === 'button' && element.props.type === 'submit')[0];
    expect(submit.props.disabled).toBe(true);
    form.props.onSubmit({ preventDefault: vi.fn() });
    expect(harness.socket.emit).not.toHaveBeenCalled();
    const markup = renderToStaticMarkup(tree);
    expect(markup).toContain(ids === null ? '正在检查游戏是否可用' : '该游戏暂不可用');
});

test('restores the last rules offset after switching through join/create', () => {
    let tree = renderMenu();
    findAll(tree, node => node.props?.children === '游戏规则')[0].props.onClick();
    tree = renderMenu();
    vi.mocked(useLayoutEffect).mock.calls.at(-1)[0]();
    window.scrollY = 3777;
    findAll(tree, node => node.props?.children === '进入 / 创建')[0].props.onClick();
    tree = renderMenu();
    vi.mocked(useLayoutEffect).mock.calls.at(-1)[0]();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
    window.scrollY = 0;
    findAll(tree, node => node.props?.children === '游戏规则')[0].props.onClick();
    renderMenu();
    vi.mocked(useLayoutEffect).mock.calls.at(-1)[0]();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 3777, behavior: 'instant' });
});

test('renders the No Thanks rulebook in both responsive rules sections', () => {
    harness.gameId = 'no-thanks';
    let tree = renderMenu();
    findAll(tree, node => node.type === 'button' && node.props?.children === '游戏规则')[0].props.onClick();
    tree = renderMenu();
    const html = renderToStaticMarkup(tree);
    const links = [...html.matchAll(/<a\b[^>]*href="[^"]*02455-GB-AmigoRule.pdf[^"]*"[^>]*>/g)]
        .map(match => match[0]);

    expect(links).toHaveLength(2);
    expect(links.every(link => link.includes('target="_blank"'))).toBe(true);
    expect(links.every(link => link.includes('rel="noopener noreferrer"'))).toBe(true);
});

test('clears Game Menu loading and shows an error when joining times out', () => {
    let tree = renderMenu();
    findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    tree = renderMenu();
    expect(findAll(tree, node => node.type === 'button' && node.props.type === 'submit')[0].props.disabled)
        .toBe(true);

    harness.callback(new Error('operation has timed out'));
    tree = renderMenu();
    expect(findAll(tree, node => node.props?.children === '连接服务器超时，请检查网络后重试')).toHaveLength(2);
    expect(findAll(tree, node => node.type === 'button' && node.props.type === 'submit')[0].props.disabled)
        .toBe(false);
});

test('renders the For Sale rulebook card in both responsive rules sections', () => {
    let tree = renderMenu();
    findAll(tree, node => node.type === 'button' && node.props?.children === '游戏规则')[0].props.onClick();
    tree = renderMenu();
    const html = renderToStaticMarkup(tree);
    expect([...html.matchAll(/href="[^"]*For-Sale_Rulebook_EN_V2.pdf[^"]*"/g)]).toHaveLength(2);
    expect([...html.matchAll(/target="_blank" rel="noopener noreferrer"/g)]).toHaveLength(2);
});

test.each([
    ['', '正在创建…', '创建房间'],
    ['ABCD', '正在进入…', '进入房间'],
])('keeps pending %s submissions clear and prevents duplicates', (code, pendingLabel, idleLabel) => {
    harness.states[1] = code;
    let tree = renderMenu();
    findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    tree = renderMenu();
    const pending = findAll(tree, node => node.type === 'button' && node.props.type === 'submit')[0];
    expect(pending.props.children).toBe(pendingLabel);
    expect(pending.props['aria-busy']).toBe(true);
    expect(findAll(tree, node => node.type === 'input').every(input => input.props.disabled)).toBe(true);
    findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    expect(harness.socket.emit).toHaveBeenCalledTimes(1);

    harness.callback(new Error('operation has timed out'));
    tree = renderMenu();
    const retry = findAll(tree, node => node.type === 'button' && node.props.type === 'submit')[0];
    expect(retry.props.children).toBe(idleLabel);
    expect(retry.props.disabled).toBe(false);
    expect(retry.props['aria-busy']).toBe(false);
    expect(findAll(tree, node => node.type === 'input').every(input => !input.props.disabled)).toBe(true);
});

test('switching language preserves draft inputs and translates an existing validation error', () => {
    harness.states[0] = 'Alice';
    harness.states[1] = 'AB';
    let tree = renderMenu();
    findAll(tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    harness.locale = 'en';
    tree = renderMenu();
    expect(findAll(tree, node => node.type === 'input').slice(0, 2).map(input => input.props.value)).toEqual(['Alice', 'AB']);
    expect(renderToStaticMarkup(tree)).toContain('Room codes must contain exactly 4 characters');
    harness.locale = 'zh-TW';
    expect(renderToStaticMarkup(renderMenu())).toContain('房間代碼必須為 4 位');
    expect(harness.socket.emit).not.toHaveBeenCalled();
});

test('a pending request uses the current locale when its timeout arrives', () => {
    findAll(renderMenu(), node => node.type === 'form')[0].props.onSubmit({ preventDefault: vi.fn() });
    harness.locale = 'en';
    expect(renderToStaticMarkup(renderMenu())).toContain('Creating room…');
    harness.callback(new Error('operation has timed out'));
    expect(renderToStaticMarkup(renderMenu())).toContain('Connection timed out. Check your network and try again.');
    harness.locale = 'zh-TW';
    expect(renderToStaticMarkup(renderMenu())).toContain('連線逾時，請檢查網路後再試一次');
    expect(harness.socket.emit).toHaveBeenCalledTimes(1);
});
