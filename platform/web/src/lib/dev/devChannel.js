// platform/web/src/lib/dev/devChannel.js
// DEV-only. Feed states to the game component through its OWN socket
// subscription, so the component cannot tell a real server from a replay.
import { socket } from '@services/socket';
export function injectInbound(event, payload) {
  socket.listeners(event).forEach((fn) => fn(payload));
}
