function listText(items = []) {
    return items.flatMap(item => typeof item === 'string' ? [item] : [item.text, ...listText(item.list)]);
}

export function searchRuleSections(sections, query) {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return sections;
    return sections.filter(section => [section.label, section.title, section.body,
        ...(section.callouts ?? [section]).flatMap(({ note, examples }) => [
            ...(typeof note === 'string' ? [note] : [note?.body, ...listText(note?.list)]),
            ...(examples || []),
        ]), ...listText(section.list)]
        .join(' ').replaceAll('**', '').toLocaleLowerCase().includes(term));
}
