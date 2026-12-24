# draw.mahirsn.net

Every release carries the built site as `mmscalidraw-web.tar.gz`. The server looks for a new release every 5 minutes and puts it in place, so nothing outside needs access to the server.

```sh
useradd --system --no-create-home --shell /usr/sbin/nologin mmscalidraw
install -D -m 755 update.sh /usr/local/lib/mmscalidraw/update.sh
install -m 644 mmscalidraw-web.service mmscalidraw-web.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now mmscalidraw-web.timer
certbot certonly --nginx -d draw.mahirsn.net --deploy-hook 'systemctl reload nginx'
install -m 644 nginx.conf /etc/nginx/sites-available/draw.mahirsn.net.conf
ln -s ../sites-available/draw.mahirsn.net.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

`systemctl start mmscalidraw-web` updates at once; `journalctl -u mmscalidraw-web` shows what happened.

## Live collaboration

[`room`](room) relays what people in a session draw and keeps the rooms' drawings and images, up to 5 GB, in `/var/lib/mmscalidraw-room`. A room nobody has opened for 180 days (`KEEP_DAYS`, 0 for never) is deleted; who has the note on a device brings the room back by opening it. It only sees encrypted data: the key is in the part of the link that browsers do not send. It changes rarely and is updated by hand.

```sh
mkdir -p /usr/local/lib/mmscalidraw/room
install -m 644 room/{index,store}.mjs room/package.json room/package-lock.json /usr/local/lib/mmscalidraw/room/
npm ci --prefix /usr/local/lib/mmscalidraw/room --omit=dev --ignore-scripts
install -m 644 mmscalidraw-room.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now mmscalidraw-room
```

## Agents

[`mcp`](mcp) lets AI agents work on a drawing in a live session over the Model Context Protocol, at `https://draw.mahirsn.net/mcp/me/<id>/<key>` (in the app: menu, Preferences, Agents). That address is given to an agent once; the app leaves with the room server, encrypted with the key in the address, which one drawing it leads to now (`/collab/agents/<id>`). `/mcp/<room>/<key>` leads to one drawing for good. The service joins the room like a person does. The address holds the key, so this service does see the drawing while an agent is connected; it keeps nothing and logs no address. `journalctl -u mmscalidraw-mcp` shows which kind of request came from which client, and how it was answered.

```sh
mkdir -p /usr/local/lib/mmscalidraw/mcp
npm ci --prefix mcp --ignore-scripts && npm run build --prefix mcp
install -m 644 mcp/{http,note,draft,tools,elements,picture,cipher,scenes,controls,scene-model}.mjs mcp/package.json mcp/package-lock.json /usr/local/lib/mmscalidraw/mcp/
npm ci --prefix /usr/local/lib/mmscalidraw/mcp --omit=dev --ignore-scripts
install -m 644 mmscalidraw-mcp.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now mmscalidraw-mcp
```

To keep the key off the server, run it next to the agent instead, with the link of the session: `npm ci --ignore-scripts` in `mcp`, then `claude mcp add excalidrawie -- node <path>/server/mcp/stdio.mjs '<link>'`.

## Development

`npm ci && npm start` in `room`, and in `mcp`; the app's development build looks for the room server on port 3002, where `mcp` finds it too.
