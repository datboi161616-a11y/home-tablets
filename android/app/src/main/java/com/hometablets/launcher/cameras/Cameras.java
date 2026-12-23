package com.hometablets.launcher.cameras;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;

import com.hometablets.launcher.BuildConfig;

import java.io.File;

/**
 * This tablet as a security camera (server and web page: cameras/ in this repo). Off until
 * somebody allows the tablet on the camera page, and chosen there from then on: front, back
 * or off. It keeps going even when another app is in front (MainActivity runs a foreground
 * service, CameraService, so Android allows the camera from the back); it steps aside only for
 * our own Camera screen, which needs the hardware. These tablets run one camera at a time: the
 * one being watched live goes first, otherwise the chosen one waits for something to move.
 *
 * Nothing on the tablet shows that a camera is on: no light, no mark on the screen. The
 * foreground service posts a notification because Android demands one, but kiosk mode turns the
 * status bar off and blocks the shade, so nobody sees it. Asked for on 22 December; the screens
 * are meant to look like ordinary kitchen screens.
 */
public final class Cameras {
    // A battery that is charged and warm all day can swell: stop at 45 °C, go on at 40 °C.
    private static final int HOT = 450, COOL = 400;
    private static final long CHECK_MS = 30_000;

    private final Context context;
    private final SharedPreferences prefs;
    private final Handler handler;
    // Only touched on the camera thread:
    private final Cam[] cams;
    private final File ready;
    private Link link;
    private Uploader uploader;
    private String which, watched = "", quality;
    private boolean hot;
    private volatile boolean capturing; // a camera is actually on; read by MainActivity to run the background service

    public Cameras(Context app) {
        context = app;
        prefs = app.getSharedPreferences("cameras", Context.MODE_PRIVATE);
        which = prefs.getString("which", "off");
        quality = prefs.getString("quality", "low");
        HandlerThread thread = new HandlerThread("cameras");
        // Trouble with a camera never takes the screens down with it.
        thread.setUncaughtExceptionHandler((t, e) -> { Log.e("HomeCamera", "cameras stopped", e); closeAll(); });
        thread.start();
        handler = new Handler(thread.getLooper());
        File working = new File(app.getFilesDir(), "cameras/working");
        ready = new File(app.getFilesDir(), "cameras/ready");
        working.mkdirs();
        ready.mkdirs();
        File[] broken = working.listFiles(); // cut off by a restart: can't be played
        if (broken != null) for (File f : broken) f.delete();
        cams = new Cam[] { new Cam(app, "front", working, ready, handler), new Cam(app, "back", working, ready, handler) };
        for (Cam c : cams) c.quality = quality;
    }

    private void closeAll() {
        for (Cam c : cams) try { c.close(); } catch (RuntimeException e) { Log.e("HomeCamera", "closing", e); }
    }

    /** on: capture (the normal state); off: step aside, e.g. for our own Camera screen. */
    public void run(boolean on) {
        if (!BuildConfig.CAMERA_SERVER.isEmpty()) handler.post(() -> { if (on) start(); else stop(); });
    }

    /** Whether a camera is on right now, so MainActivity runs the background service only when needed. */
    public boolean capturing() { return capturing; }

    private void start() {
        if (link != null) return;
        try {
            Server server = new Server(prefs);
            uploader = new Uploader(ready, server);
            Link[] mine = new Link[1];
            mine[0] = new Link(server, (camera, watch, q) -> handler.post(() -> {
                if (link != mine[0]) return; // (an answer to an earlier link)
                if (!camera.equals(which)) prefs.edit().putString("which", which = camera).apply();
                if (!q.equals(quality)) { // a new resolution: reopen the camera with it
                    prefs.edit().putString("quality", quality = q).apply();
                    for (Cam c : cams) { c.quality = q; c.close(); }
                }
                watched = watch;
                arrange();
            }));
            link = mine[0];
        } catch (Exception e) {
            Log.e("HomeCamera", "no camera server", e);
            return;
        }
        uploader.start();
        link.start();
        check.run();
    }

    private void stop() {
        if (link == null) return;
        handler.removeCallbacks(check);
        link.interrupt();
        uploader.interrupt();
        link = null;
        watched = "";
        arrange();
    }

    private final Runnable check = new Runnable() {
        @Override public void run() {
            Intent battery = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int temp = battery == null ? 0 : battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0);
            hot = temp >= (hot ? COOL : HOT);
            for (Cam c : cams) c.check();
            arrange(); // (also opens a camera again that failed)
            handler.postDelayed(this, CHECK_MS);
        }
    };

    private void arrange() {
        boolean may = link != null && !hot && !which.equals("off")
                && context.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        capturing = may;
        String on = !may ? "" : watched.isEmpty() ? which : watched;
        for (Cam c : cams) {
            c.record = c.name.equals(which);
            c.live = c.name.equals(watched) ? link : null;
            if (!c.name.equals(on)) c.close();
        }
        for (Cam c : cams) if (c.name.equals(on)) c.open();
    }
}
