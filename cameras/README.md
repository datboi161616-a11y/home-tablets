# Tablets as security cameras (experimental)

Records a tablet's front and back cameras around the clock and sends the video to a PC at
home, where you watch it in a browser. **Not yet compiled or run on a tablet.**

It is a separate app from the launcher in `android/`, installed over USB. No workflow builds
or releases it, so it reaches no tablet by itself.

- `android/`: the tablet app, "Home Camera". 720p clips of about a minute, no sound.
- `server/`: `server.mjs` (Node, nothing to install), the web page, and `test.mjs`.
- `setup-camera.ps1`: puts the app on the one tablet plugged in over USB.

## Use

1. `node cameras/server/server.mjs` (footage in `D:\SecurityCameras`; or give a folder and port).
   The first start writes `config.json` there, with the password for the web page.
   Windows asks whether to let Node through the firewall: private networks only.
2. Build the app: `gradle -p cameras/android assembleDebug` (JDK 17, Android SDK 34).
3. `.\cameras\setup-camera.ps1 -Name kitchen`, then tap **Start recording** on the tablet.
4. Watch at `http://<the PC's address>:8090`. New video appears about a minute behind.

The PC has to stay awake and keep the same address (reserve it in the router). While it is
off, a tablet keeps up to 3 GB of clips and sends them later.

## Good to know

- **Disk:** about 11 GB a day per camera. Under 50 GB free (`minFreeGB`), the oldest day goes.
- **Both cameras at once** may be more than the tablet can do; it then records the front only,
  and the app says so. Choose `-Cameras back` for the back one.
- **REC mark:** always on the screen while the app runs. It won't record without it.
- **Heat:** recording pauses at a battery temperature of 45 °C and goes on at 40 °C.
  Use a wall charger; look at the battery for swelling now and then.
- **The launcher's Camera screen** can't share a camera: recording stops while it is open and
  comes back within about 30 seconds.
- **Never forward the port on the router:** the page is plain http. From outside, use a private
  network such as Tailscale.

## Still to find out on a real tablet

Whether both cameras run at once; that clips follow each other without a gap and the right way
up; memory (these tablets have 2 GB and are nearly full); temperature and charge after a day.
