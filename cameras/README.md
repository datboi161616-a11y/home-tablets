# Tablets as security cameras (experimental)

A tablet watches for movement and sends a clip of about a minute to the Lightsail server when
something moves. Any camera can also be watched live, in a browser, from anywhere. **Compiles, but has not yet been run on a tablet.**

It is a separate app from the launcher in `android/`, installed over USB. No workflow builds
or releases it, so it reaches no tablet by itself.

- `android/`: the tablet app, "Home Camera". 720p clips, from 5 seconds before the movement; no sound.
- `server/`: `server.mjs` (Node, nothing to install), the web page, `install.sh`, `test.mjs`.
- `setup-camera.ps1`: puts the app on the one tablet plugged in over USB.

## Use

1. Copy `cameras/server/` to the server and run `sudo bash install.sh <its public address>`.
   It prints what step 3 needs. Run it again to update; footage and keys stay.
2. Build the app: `gradle -p cameras/android assembleDebug` (JDK 17, Android SDK 34).
3. `.\cameras\setup-camera.ps1 -Name kitchen -Server ... -Key ... -Fingerprint ...`, then tap
   **Turn the camera on** on the tablet.
4. Watch at `https://<the address>`. The server has no domain, so the browser
   warns about its certificate the first time.

While the internet is down, a tablet keeps up to 3 GB of clips and sends them later.

## Good to know

- **Clips:** a clip runs on while things keep moving (at most 5 minutes, then the next starts).
  `Motion.java` decides what counts as movement; `CHANGE` and `ENOUGH` set how sensitive it is.
- **Live:** about 5 pictures a second, 640 x 360, sent only while somebody watches. It stops when
  the page is closed or hidden.
- **Disk:** about 11 MB a minute of clips. Under 15 GB free (`minFreeGB`), the oldest go.
- **Address:** the server's changes if it is stopped and started in Lightsail (a restart is
  fine), and the tablets then need the new one. Attaching a static IP prevents that, and
  changes the address once, so do it before setting up tablets.
- **Both cameras at once** may be more than the tablet can do. It then watches the front one (or
  the one chosen with `-Cameras`), and turns to the other only while that one is viewed live;
  nothing is noticed on the first meanwhile.
- **Red dot:** in the top right corner whenever a camera is on, like the light on any security
  camera. The app doesn't turn a camera on without permission to show it.
- **Heat:** the cameras pause at a battery temperature of 45 °C and goes on at 40 °C.
  Use a wall charger; look at the battery for swelling now and then.
- **The launcher's Camera screen** can't share a camera: this app's camera is off while it is open and
  comes back within about 30 seconds.

## Still to find out on a real tablet

Whether both cameras run at once; false alarms and missed movement, by day and at night; that
clips are the right way up; memory (these tablets have 2 GB and are nearly full); temperature and
charge after a day.
