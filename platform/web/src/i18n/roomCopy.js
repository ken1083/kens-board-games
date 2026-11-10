export const roomFeedbackKeys = Object.freeze({
    rate_limited: 'rateLimited',
    invalid_request: 'invalidRequest',
    game_unavailable: 'gameUnavailable',
    invalid_game_type: 'invalidGameType',
    invalid_room_code: 'invalidRoomCode',
    room_capacity: 'roomCapacity',
    room_code_format: 'roomCodeFormat',
    invalid_rejoin: 'invalidRejoin',
    room_or_member_not_found: 'roomOrMemberMissing',
    member_capacity: 'memberCapacity',
    game_in_progress: 'joinGameInProgress',
    room_not_found: 'roomMissing',
    seat_game_started: 'seatGameStarted',
    invalid_seat: 'invalidSeat',
    member_not_found: 'memberMissing',
    seat_occupied: 'seatOccupied',
    leave_seat_game_started: 'leaveSeatGameStarted',
    already_unseated: 'alreadyUnseated',
    server_request_failed: 'serverRequestFailed',
    not_connected_to_room: 'notConnectedToRoom',
    host_only_start: 'hostOnlyStart',
    game_already_playing: 'gameAlreadyPlaying',
    seats_required: 'seatsRequired',
});

export function roomRequestFailure(response, fallbackKey) {
    const code = response?.code;
    if (!Object.hasOwn(roomFeedbackKeys, code)) return response?.error || { key: fallbackKey };
    const key = `room:feedback.${roomFeedbackKeys[code]}`;
    return response.params ? { key, params: response.params } : { key };
}

export function formatRoomNames(names, locale) {
    const formatter = new Intl.ListFormat(locale, { type: 'conjunction' });
    if (!locale.startsWith('zh')) return formatter.format(names);

    // Only change the separator. A nickname may itself contain 和 or 、.
    return formatter.formatToParts(names).map(part => part.type === 'literal'
        ? part.value.replace(/[和及與]/g, ' $& ') : part.value).join('');
}

export function renderRoomMessage(message, t, locale) {
    if (typeof message?.key !== 'string') return message;
    const params = message.params;
    return t(message.key, Array.isArray(params?.names)
        ? { ...params, names: formatRoomNames(params.names, locale) } : params);
}

export function localizeRoomVariant(variant, gameId, t) {
    const copy = t(`games:${gameId}.roomSettings.${variant.key}`, {
        returnObjects: true,
        skipInterpolation: true,
    });
    if (!copy || typeof copy !== 'object') return variant;

    const localized = { ...variant, label: copy.label, description: copy.description };
    if (variant.options) {
        localized.options = variant.options.map(option => ({
            ...option,
            label: copy.options?.[String(option.value)] ?? option.label,
        }));
    }
    if (variant.warn) localized.warn = value => variant.warn(value, key => copy[key]);
    return localized;
}
