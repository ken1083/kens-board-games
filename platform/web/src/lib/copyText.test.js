import { afterEach, expect, test, vi } from 'vitest';
import { copyText } from './copyText';

afterEach(() => vi.unstubAllGlobals());

test.each(['missing', 'rejected', 'failure'])('clipboard %s uses and cleans up a selected-text fallback', async mode => {
    const input = { style: {}, focus: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn() };
    const focus = vi.fn();
    const container = { appendChild: vi.fn() };
    const execCommand = vi.fn(() => mode !== 'failure');
    vi.stubGlobal('navigator', mode === 'rejected' ? { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } } : {});
    vi.stubGlobal('document', { body: container, activeElement: { focus }, createElement: () => input, execCommand });
    if (mode === 'failure') await expect(copyText('ABCD')).rejects.toThrow('Copy unavailable');
    else await copyText('ABCD');
    expect(input.value).toBe('ABCD');
    expect(input.setSelectionRange).toHaveBeenCalledWith(0, 4);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(input.remove).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
});

test('uses the modern API without creating a selection control', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await copyText('ABCD', {});
    expect(writeText).toHaveBeenCalledWith('ABCD');
});
