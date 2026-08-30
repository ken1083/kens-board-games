export const scenarios = [{
    id: 'opening',
    label: 'Opening board',
    description: 'A deterministic two-player opening for checking the board, rugs, and turn status.',
    seats: [{ name: 'You' }, { name: 'Mira' }],
    seed: { rngSeed: 42, replay: { settings: {}, actions: [] } },
}];
