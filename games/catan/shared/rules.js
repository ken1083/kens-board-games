// Chapter order follows play: goal, setup, the turn (roll and resolve, then main-phase actions), achievements,
// then map reference and room settings.
// Keep chapter order and layout here. Text (brief, source, chapters) lives in the catan:rules locale catalogs.
export const rules = {
    // Official CATAN GmbH rulebook (base game, 2025), linked rather than copied.
    rulebook: { href: 'https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf' },
    sections: [
        { id: 'victory', emoji: '🏆' },
        { id: 'setup', emoji: '🏘️', ordered: true },
        { id: 'turn', emoji: '🎲', ordered: true },
        { id: 'production', emoji: '🌾' },
        { id: 'robber', emoji: '🦹', ordered: true },
        { id: 'building', emoji: '🏗️' },
        { id: 'bank-trade', emoji: '⚓' },
        { id: 'player-trade', emoji: '🤝', ordered: true },
        { id: 'dev-cards', emoji: '🎴' },
        { id: 'longest-road', emoji: '🛣️' },
        { id: 'largest-army', emoji: '⚔️' },
        { id: 'map-composition', emoji: '🗺️' },
        { id: 'fog-island', emoji: '🌫️' },
        { id: 'room-settings', emoji: '⚙️' },
    ],
};
