# Deploy To Render

This Blueprint deploys one free Render web service. It serves the built client
and Socket.IO from the same origin. Render provides `RENDER_EXTERNAL_URL`, so
production uses that URL for socket-origin validation and secure session
cookies. Development sessions remain disabled in production.

## First Deploy

1. Push the completed branch to GitHub.
2. Create a Render account and connect the GitHub repository.
3. Open **Blueprints**, choose **New Blueprint Instance**, select the
   repository, and apply `render.yaml`.
4. Wait for the build and `/healthz` check to succeed. Copy the generated
   `onrender.com` URL shown in the service header.
5. In two private/incognito browser sessions at that URL, create a room, join
   it, start a game, and send chat messages.

Render generates `SESSION_SECRET`; never copy it into the repository.
`NODE_ENV=production` is declared explicitly: without it the server falls back
to a public development session secret and enables dev-only routes. Because
npm then skips devDependencies, the build uses `npm ci --include=dev` so Vite
is still installed. Room codes are identifiers, not secrets. `ROOM_SNAPSHOT_PATH` is deliberately
empty: rooms are lost when the service sleeps, restarts, or deploys.

Per-address limits (30 Socket.IO connections per minute, room joins) key on
`clientAddress()` in `platform/server/src/middlewares/security.js`. Traffic
reaches the app through Cloudflare and Render's load balancer. Both append to
`X-Forwarded-For`, so its leftmost entry is client-controlled and is never used.
On Render (`RENDER=true`) the address is `CF-Connecting-IP`: Cloudflare sets it
and rejects public requests that send their own. Elsewhere it is the TCP peer.
Sources: [Render DDoS article](https://render.com/articles/how-render-handles-ddos-attacks),
[PocketBase on Render](https://render.com/articles/host-pocketbase-on-render),
[default environment variables](https://render.com/docs/environment-variables).

## Logs And Incident Investigation

- Destination: Render Logs page via process stdout.
- Retention: 7 days on the Hobby workspace.
- Default: `LOG_LEVEL=info`; temporarily set `debug`, redeploy, then restore
  `info`.
- No application log files exist.
- `game_engine.rejected` identifies a skipped engine by `gameType` and safe
  `reason`; `missing_state_projection` also names `getStateForPlayer`.
  `game_engines.loaded` lists both loaded and rejected game IDs. Other games
  continue running; no available engines causes the existing fatal startup log.
- `game_state.rejected` means a runtime privacy projection was unavailable or
  failed. No authoritative state is sent as a fallback; the failure log omits
  the original projection exception and game state.
- To read copied lines as a filterable list, run `npm run dev`, open `/dev/logs` and choose Paste.
- Only `npm run dev` pipes its output through `pino-pretty`. `npm start`, and so Render, prints
  raw JSON.
- Start investigation with `level:error` or `level:fatal`.
- Narrow by release and `instanceId`, then `playerId`/`gameType`/`roomId`.
- Compare the nearest `ops.snapshot` for sockets, rooms, memory, event-loop
  delay, and drops.
- `persistence.write_failed` without a later `persistence.recovered` means
  persistence remains unhealthy.
- Configure a Render workspace log stream with 30-day external retention only
  after a real incident is discovered too late for the 7-day window.

## Troubleshooting And Recovery

Read failures in **Service > Logs**. Confirm the Blueprint is using Node
`22.23.5`, the build command is `npm ci --include=dev && npm run build`, and the start
command is `npm start`.

To retry a failed or stale deployment, use **Manual Deploy > Deploy latest
commit**. To return to a known working release, open **Deploys**, select one
of the two most recent previous successful deploys, choose **Rollback**, then
confirm **Rollback to this deploy**. Dashboard rollback disables auto-deploys;
after fixing the issue, re-enable Auto-Deploy in **Service > Settings** before
expecting future commits to deploy.

Free web services spin down after 15 minutes without inbound HTTP or WebSocket
traffic. The next request or connection takes about one minute to start the
service. Render's filesystem is ephemeral, so restarts, redeploys, and sleep
discard rooms; this deployment accepts that loss.

Sources: [Render Blueprints](https://render.com/docs/blueprint-spec), [Render
environment variables](https://render.com/docs/environment-variables), and
[Render free-instance behavior](https://render.com/docs/free), and [Render
rollbacks](https://render.com/docs/rollbacks).
