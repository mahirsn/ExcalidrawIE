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
