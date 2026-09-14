import { expect, test, vi } from 'vitest';
import { mainActionEnter } from './mainActionEnter';

test('Enter activates only the enabled game action, leaving controls and overlays alone', () => {
    const button = { disabled: false, click: vi.fn(), ownerDocument: { querySelectorAll: () => [] } };
    const event = { key: 'Enter', target: { closest: () => null }, preventDefault: vi.fn() };
    mainActionEnter(event, button);
    expect(button.click).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    button.click.mockClear();
    event.preventDefault.mockClear();
    for (const field of ['defaultPrevented', 'isComposing', 'repeat', 'ctrlKey', 'metaKey', 'altKey', 'shiftKey']) {
        mainActionEnter({ ...event, [field]: true }, button);
    }
    mainActionEnter({ ...event, key: 'Space' }, button);
    mainActionEnter({ ...event, target: { closest: () => ({}) } }, button);
    mainActionEnter(event, { ...button, disabled: true });
    mainActionEnter(event, null);
    mainActionEnter(event, { ...button, ownerDocument: { querySelectorAll: () => [{ getClientRects: () => [{}] }] } });
    expect(button.click).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
});
