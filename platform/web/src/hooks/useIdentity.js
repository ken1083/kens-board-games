let playerId = null;

export function setPlayerId(id) {
  playerId = id;
}

export function getPlayerId() {
  if (!playerId) throw new Error('Player identity is not initialized');
  return playerId;
}

export function useIdentity() {
  return getPlayerId();
}
