# Quick Math – online sync server (optional)

The app works fully offline without this. Run this small server only if you want progress to sync between your devices automatically, through a computer of your own. You don't need any outside service or account.

It needs **Python 3.8+** and nothing else. It does two things:

1. It serves the app itself, so you open the app at the server's address.
2. It stores each user's progress in one SQLite file (`server/qm-sync.db`).

## 1. Run it on your computer

From the `Quick Math` folder:

```bash
python3 server/sync_server.py
```

Open **http://localhost:8080** and go to **Progress → Sync between devices → Online sync → Set up…**

- **First device:** the server address is filled in for you. Press **New key**, then **Connect and sync**.
- **Other devices:** open the app from the same server, press **Show sync key** on the first device, paste that key into **Set up…**, then press **Connect and sync**.

After that, every finished run uploads automatically. Opening the Progress page also downloads runs from your other devices. Runs are merged and never lost. If two devices sync at the same moment, the server detects it and the app retries.

Options:

```bash
python3 server/sync_server.py --port 9000 --db ~/qm-sync.db
QM_SYNC_TOKEN='choose-a-password' python3 server/sync_server.py   # require a server password
```

## 2. Use it from your phone on the same Wi-Fi

1. Find the computer's local IP with `hostname -I` (Linux) or `ipconfig` (Windows).
2. On the phone, open `http://<that-ip>:8080`.
3. Let port 8080 through the firewall if needed, for example with `sudo ufw allow 8080/tcp`.

Plain http is fine on your home network. The one difference is that "Copy" won't fill the clipboard automatically, so select the text and copy it yourself.

## 3. Reach it from anywhere (VPS or Raspberry Pi) with HTTPS

Over the internet, **use HTTPS and set a server password**, because anyone who has your sync key can read and change your progress.

The simplest way is to put **Caddy** in front of the server. Caddy is free, open-source and gets certificates automatically. You need a domain or subdomain that points to the machine.

```bash
# on the VPS / Pi
sudo apt install caddy
QM_SYNC_TOKEN='choose-a-password' python3 server/sync_server.py --host 127.0.0.1 --port 8080
```

Put this in `/etc/caddy/Caddyfile`, then run `sudo systemctl reload caddy`:

```
quickmath.yourdomain.com {
    reverse_proxy 127.0.0.1:8080
}
```

Then open `https://quickmath.yourdomain.com` on every device.

If you would rather keep the app on another static host (such as GitHub Pages) and only run the sync API here, that works too, because the server allows cross-origin requests. The sync server must then also be https. A browser won't let an https page call an http server.

### Keep it running (systemd)

Create `/etc/systemd/system/quickmath.service` (change the paths and the user):

```
[Unit]
Description=Quick Math sync server
After=network.target

[Service]
User=pi
WorkingDirectory=/home/pi/Quick Math
Environment=QM_SYNC_TOKEN=choose-a-password
ExecStart=/usr/bin/python3 server/sync_server.py --host 127.0.0.1 --port 8080
Restart=always

[Install]
WantedBy=multi-user.target
```

Then run `sudo systemctl enable --now quickmath`.

## Backups and privacy

- To back up everything, copy `qm-sync.db`. The JSON export on the Progress page still works as well.
- The server stores only a hash of each sync key, and it never writes keys to its log.
- Turning sync off on a device keeps the data both on that device and on the server.
- **Reset progress** clears only the device. If you reconnect with the same key, the server data comes back. To start fully from zero, use a new key.

## API (for reference)

| Method | Path | Meaning |
|---|---|---|
| GET | `/api/health` | `{"ok":true,"app":"quick-math-sync","tokenRequired":…}` |
| GET | `/api/sync/<key>` | stored progress, `ETag` = revision; 404 if nothing stored yet |
| PUT | `/api/sync/<key>` | store progress; `If-Match: <revision>` (or `*` for the first write), 409 if someone synced in between |

Send the server password, if one is set, as the `X-QM-Token` header.
