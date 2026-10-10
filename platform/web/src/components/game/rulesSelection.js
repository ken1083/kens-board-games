export function clearRuleSelection(container, onChapterSelect) {
    const section = Array.from(container?.querySelectorAll('.rr-section[data-selected="true"]') || [])
        .find(node => node.getClientRects().length > 0);
    if (!section) return false;
    onChapterSelect?.(null);
    return true;
}

export function handleRuleEscape(event, container, onChapterSelect) {
    if (event.key !== 'Escape' || event.isComposing || event.nativeEvent?.isComposing
        || !clearRuleSelection(container, onChapterSelect)) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
}
