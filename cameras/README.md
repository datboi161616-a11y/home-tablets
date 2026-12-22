# Tablets as security cameras

Every tablet's app (`android/`, package `cameras`) can be a security camera: it watches for
movement, sends a clip of about a minute to the Lightsail server when something moves, and can
be watched live from anywhere. It comes with the app's ordinary update over Wi-Fi; there is
nothing to do on the tablet. **Off until the tablet is allowed on the camera page.**

`server/` is the other half: `server.mjs` (Node, nothing to install), the web page, `install.sh`, `test.mjs`.

## Use

1. Copy `cameras/server/` to the server and run `sudo bash install.sh <its public address>`.
   Run it again to update; footage, tablets and password stay.
2. Put the line it prints in the GitHub secret `CAMERA_SERVER`. App builds without it have no
   camera function at all.
3. At home (on the same internet connection as the tablets), open `https://<the address>`. Each
   updated tablet is listed there by itself: name it and press **Allow as camera**. The server has
   no domain, so the browser warns about its certificate the first time.
4. From then on it works from anywhere. Front camera, back camera or off, and the name, are set per tablet on that page.

While the internet is down, a tablet keeps up to 3 GB of clips and sends them later.

## Good to know

- **When it runs:** while the app's own screens are in front. It pauses while another app
  (YouTube, Maps) or the app's Camera screen is open, and carries on by itself afterwards.
- **One camera at a time:** the TB-X606FA can't run both. Watching the other one live pauses
  the lookout for movement until you stop.
- **Nothing shows on the tablet** when a camera is on: no light, no mark on the screen. The
  camera page is the only place that says which tablets are watching.
- **Clips:** 720p, no sound, from 5 seconds before the movement. A clip runs on while things keep moving
  (at most 5 minutes, then the next starts). `Motion.java` decides what counts as movement;
  `CHANGE` and `ENOUGH` set how sensitive it is.
- **Live:** about 5 pictures a second, 640 x 480, sent only while somebody watches. It stops when
  the page is closed or hidden.
- **Disk:** about 11 MB a minute of clips. Under 15 GB free (`minFreeGB`), the oldest go.
- **Address:** the server's changes if it is stopped and started in Lightsail (a restart is
  fine), and the app then needs a new build. Attaching a static IP prevents that, and
  changes the address once, so do it before publishing.
- **Heat:** the camera pauses at a battery temperature of 45 °C and goes on at 40 °C.
  Use a wall charger; look at the battery for swelling now and then.

## Still to find out

False alarms and missed movement, by day and at night; temperature and charge after a day.
