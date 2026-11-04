// Historical approved-draft reader, used only by verification and review tooling.
export function readApprovedCopy(markdown) {
    const entries = {};
    const games = {};
    const briefs = {};
    const rows = markdown.split(/\r?\n/).filter(line => line.startsWith('| ')).map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
    for (const row of rows) {
        const match = row[0].match(/^([LM]\d{2}) /);
        if (match) entries[match[1]] = { 'zh-CN': row[2], 'zh-TW': row[3], en: row[4] };
        if (row[0].startsWith('M12.one ')) entries.M12.en_one = row[4];
        if (row[0].startsWith('M12.other ')) entries.M12.en_other = row[4];
        if (/^(treasure-hunt|marrakech|battle-line|catan|no-thanks|high-society|for-sale)$/.test(row[0])) {
            games[row[0]] = {};
            for (const [index, locale] of ['zh-CN', 'zh-TW', 'en'].entries()) {
                const separator = row[index + 1].match(/\s*[/／]\s*/);
                if (!separator) throw new Error('Missing game description separator: ' + row[0]);
                games[row[0]][locale] = { name: row[index + 1].slice(0, separator.index), description: row[index + 1].slice(separator.index + separator[0].length) };
            }
        }
    }
    const names = { 'Treasure Hunt': 'treasure-hunt', Marrakech: 'marrakech', 'Battle Line': 'battle-line', Catan: 'catan', 'No Thanks!': 'no-thanks', 'High Society': 'high-society', 'For Sale': 'for-sale' };
    for (const row of rows) if (names[row[0]]) briefs[names[row[0]]] = { 'zh-TW': row[1], en: row[2] };
    if (Object.keys(entries).length !== 22 || Object.keys(games).length !== 7 || Object.keys(briefs).length !== 7) throw new Error('Incomplete P04 draft tables');
    if (!entries.M12.en_one || !entries.M12.en_other) throw new Error('Missing editable M12 plural rows');
    return { entries, games, briefs };
}

export function formatApprovedCopy(data, key, locale, params = {}) {
    let text = data.entries[key]?.[locale];
    if (!text) throw new Error('Missing draft copy: ' + key + ' ' + locale);
    if (key === 'M12' && locale === 'en') text = data.entries.M12[params.count === 1 ? 'en_one' : 'en_other'];
    return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match);
}
