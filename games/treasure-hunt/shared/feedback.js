export const TREASURE_HUNT_ERROR_CODES = Object.freeze({
    gameOver: 'treasure_hunt_game_over',
    invalidPhase: 'treasure_hunt_invalid_phase',
    notParticipant: 'treasure_hunt_not_participant',
    treasureLetter: 'treasure_hunt_treasure_letter',
    startLetter: 'treasure_hunt_start_letter',
    sameCell: 'treasure_hunt_same_cell',
    setupComplete: 'treasure_hunt_setup_complete',
    noSelection: 'treasure_hunt_no_selection',
    notYourTurn: 'treasure_hunt_not_your_turn',
    placeFirst: 'treasure_hunt_place_first',
    placeOutOfBounds: 'treasure_hunt_place_out_of_bounds',
    placeEmpty: 'treasure_hunt_place_empty',
    placeOccupied: 'treasure_hunt_place_occupied',
    moveFirst: 'treasure_hunt_move_first',
    moveOutOfBounds: 'treasure_hunt_move_out_of_bounds',
    moveAdjacent: 'treasure_hunt_move_adjacent',
    moveBlocked: 'treasure_hunt_move_blocked',
});

export const TREASURE_HUNT_ERROR_KEYS = Object.freeze(Object.fromEntries(
    Object.entries(TREASURE_HUNT_ERROR_CODES).map(([id, code]) => [code, `treasure-hunt:errors.${id}`]),
));

export const TREASURE_HUNT_RECORD_CODES = Object.freeze({
    setupStarted: 'treasureHuntSetupStarted',
    treasureConfirmed: 'treasureHuntTreasureConfirmed',
    setupFinished: 'treasureHuntSetupFinished',
    gameStarted: 'treasureHuntGameStarted',
    deadGate: 'treasureHuntDeadGate',
    obstaclePlaced: 'treasureHuntObstaclePlaced',
    playerMoved: 'treasureHuntPlayerMoved',
    foundTreasure: 'treasureHuntFoundTreasure',
    deadlock: 'treasureHuntDeadlock',
});

export const TREASURE_HUNT_RECORD_KEYS = Object.freeze(Object.fromEntries(
    Object.entries(TREASURE_HUNT_RECORD_CODES).map(([id, code]) => [code, `treasure-hunt:records.${id}`]),
));

const R = TREASURE_HUNT_RECORD_CODES;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.trim().length > 0;
const coord = value => Number.isInteger(value) && value >= 1 && value <= 9;
const steps = value => Number.isInteger(value) && value >= 0 && value <= 80;
const letter = value => typeof value === 'string' && /^[A-H]$/.test(value);
const distances = value => Array.isArray(value) && value.length >= 2 && value.length <= 3
    && Array.from(value).every(row => isObject(row) && name(row.name) && steps(row.steps));
const schemas = {
    [R.treasureConfirmed]: { name, target: name },
    [R.setupFinished]: { name },
    [R.gameStarted]: { name },
    [R.deadGate]: { name, row: coord, column: coord, next: name },
    [R.obstaclePlaced]: { name, row: coord, column: coord },
    [R.playerMoved]: { name, row: coord, column: coord, next: name },
    [R.foundTreasure]: { name, letter },
    [R.deadlock]: { name, distances },
};

export function readTreasureHuntRecord(value) {
    if (!isObject(value) || typeof value.code !== 'string' || !Object.hasOwn(TREASURE_HUNT_RECORD_KEYS, value.code)) return null;
    const { code } = value;
    if (code === R.setupStarted) return { code };
    if (!isObject(value.params)) return null;
    const params = {};
    for (const [key, validate] of Object.entries(schemas[code])) {
        const field = value.params[key];
        if (!validate(field)) return null;
        params[key] = field;
    }
    if (code === R.deadlock) params.distances = params.distances.map(({ name, steps }) => ({ name, steps }));
    return { code, params };
}

export function readTreasureHuntStateRecord(state) {
    const record = readTreasureHuntRecord(state?.messageDescriptor);
    if (record && (record.code === R.foundTreasure || record.code === R.deadlock)
        && state.winner !== record.params.name) return null;
    return record;
}
