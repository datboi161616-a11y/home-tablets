# Tablets as security cameras (experimental)

Records a tablet's front and back cameras around the clock and sends the video to the
Lightsail server, where you watch it in a browser from anywhere. **Not yet compiled or run on a tablet.**

It is a separate app from the launcher in `android/`, installed over USB. No workflow builds
or releases it, so it reaches no tablet by itself.

- `android/`: the tablet app, "Home Camera". 720p clips of about a minute, no sound.
- `server/`: `server.mjs` (Node, nothing to install), the web page, `install.sh`, `test.mjs`.
- `setup-camera.ps1`: puts the app on the one tablet plugged in over USB.

## Use

1. Copy `cameras/server/` to the server and run `sudo bash install.sh <its public address>`.
   It prints what step 3 needs. Run it again to update; footage and keys stay.
2. Build the app: `gradle -p cameras/android assembleDebug` (JDK 17, Android SDK 34).
3. `.\cameras\setup-camera.ps1 -Name kitchen -Server ... -Key ... -Fingerprint ...`, then tap
   **Start recording** on the tablet.
4. Watch at `https://<the address>`. New video appears about a minute behind. The server has no
   domain, so the browser warns about its certificate the first time.

While the internet is down, a tablet keeps up to 3 GB of clips and sends them later.

## Good to know

- **Disk:** about 11 GB a day per camera. Under 15 GB free (`minFreeGB`), the oldest clips go.
  The 80 GB server holds about 5 days from one camera, or 2.5 days from one tablet with both.
- **Upload:** about 1 Mbps per camera, all day.
- **Address:** the server's changes if it is stopped and started in Lightsail (a restart is
  fine), and the tablets then need the new one. Attaching a static IP prevents that, and
  changes the address once, so do it before setting up tablets.
- **Both cameras at once** may be more than the tablet can do; it then records the front only,
  and the app says so. Choose `-Cameras back` for the back one.
- **REC mark:** always on the screen while the app runs. It won't record without it.
- **Heat:** recording pauses at a battery temperature of 45 °C and goes on at 40 °C.
  Use a wall charger; look at the battery for swelling now and then.
- **The launcher's Camera screen** can't share a camera: recording stops while it is open and
  comes back within about 30 seconds.

## Still to find out on a real tablet

Whether both cameras run at once; that clips follow each other without a gap and the right way
up; memory (these tablets have 2 GB and are nearly full); temperature and charge after a day.
