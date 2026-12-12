package com.hometablets.launcher;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Self-update for the launcher app itself (the web app updates on its own).
 *
 * GitHub Actions publishes each build as a release tagged "app-<versionCode>"
 * with a home-tablets.apk attached. If that number is higher than ours, we
 * download it and install it. Device-owner tablets install silently.
 *
 * Asked for from two places: the screen (MainActivity, a minute after it opens and every
 * six hours) and UpdateJob (Android's own scheduler, in a separate process, so a version
 * whose screen crashes can still fetch its fix). Neither needs a screen to be showing.
 */
final class Updater {
    private Updater() {}

    private static volatile boolean running = false;

    // A newer app installs by itself only when nobody is using the screen: between 1 and 5 in
    // the morning. (Installing closes the app for a moment: it used to happen at any time of
    // day, in the middle of a ringing timer or a video being recorded.) Two exceptions: a
    // check somebody asked for, and a screen that isn't running properly (it hasn't said
    // "alive" for a while: a version that crashes must be replaced at once, not tonight).
    private static final String ALIVE_KEY = "aliveAt";
    private static final long ALIVE_MS = 3 * 60 * 60 * 1000L; // the screen says "alive" every hour

    /** The screen is up and running (called from MainActivity's hourly look). */
    static void alive(Context c) {
        c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().putLong(ALIVE_KEY, System.currentTimeMillis()).apply();
    }

    private static boolean quietHours() {
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        return h >= 1 && h < 5;
    }

    private static boolean screenHealthy(Context c) {
        // Just switched on (a car tablet that was off all night): the screen hasn't had time to
        // say "alive" yet. It used to count as broken, and the update installed a minute after
        // switching on, closing the screens just as somebody opened Maps.
        if (android.os.SystemClock.elapsedRealtime() < ALIVE_MS) return true;
        long at = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_MULTI_PROCESS).getLong(ALIVE_KEY, 0);
        return at > 0 && System.currentTimeMillis() - at < ALIVE_MS;
    }

    private static final long IDLE_MS = 30 * 60 * 1000L;

    /**
     * May a newer app install by itself now? Not over a hotspot or other metered connection
     * (the phone's data, in the car) while home Wi-Fi is likely soon (MainActivity.waitForWifi). Otherwise: a screen that isn't running properly, at once;
     * between 1 and 5 in the morning; or, for a tablet that is off at night (the car's),
     * whenever it is charging with the screens in front and nobody has touched it for half
     * an hour. Installing closes the app for a few seconds.
     */
    private static boolean goodMoment(Context c) {
        if (MainActivity.waitForWifi(c)) return false;
        if (!screenHealthy(c)) return true;
        if (quietHours()) return true;
        // (Not while a kitchen timer is counting or ringing: installing closes the screens.)
        long touched = MainActivity.lastTouchAt;
        return MainActivity.inFront && !MainActivity.timerGoing && MainActivity.charging(c)
                && android.os.SystemClock.elapsedRealtime() - touched > IDLE_MS;
    }

    static void check(Context a, boolean userInitiated) { check(a, userInitiated, null); }

    /** `whenDone` runs (on the checking thread) once the check is over, whatever came of it. */
    static void check(Context a, boolean userInitiated, Runnable whenDone) {
        if (running) { if (whenDone != null) whenDone.run(); return; }
        running = true;
        new Thread(() -> {
            try {
                JSONObject rel = new JSONObject(get("https://api.github.com/repos/" + BuildConfig.UPDATE_REPO + "/releases/latest"));
                String tag = rel.optString("tag_name", "");
                int latest = tag.startsWith("app-") ? Integer.parseInt(tag.substring(4)) : 0;
                if (latest <= BuildConfig.VERSION_CODE) {
                    toast(a, userInitiated, "App is up to date (version " + BuildConfig.VERSION_NAME + ")");
                    return;
                }
                String apkUrl = null;
                JSONArray assets = rel.getJSONArray("assets");
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject asset = assets.getJSONObject(i);
                    if (asset.getString("name").endsWith(".apk")) apkUrl = asset.getString("browser_download_url");
                }
                if (apkUrl == null) return;
                if (!userInitiated && !goodMoment(a)) {
                    Log.i("HomeTablet", "Update 1." + latest + " is waiting for a quiet moment");
                    return;
                }
                toast(a, userInitiated, "Downloading update 1." + latest + "…");
                install(a, apkUrl);
            } catch (Exception e) {
                Log.w("HomeTablet", "Update check failed", e);
                toast(a, userInitiated, "Couldn't check for updates");
            } finally {
                running = false;
                if (whenDone != null) { try { whenDone.run(); } catch (Exception ignored) { } }
            }
        }).start();
    }

    private static void install(Context a, String apkUrl) throws Exception {
        PackageInstaller pi = a.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(a.getPackageName());
        int id = pi.createSession(params);
        boolean handedOver = false;
        try (PackageInstaller.Session session = pi.openSession(id)) {
            HttpURLConnection c = open(apkUrl);
            try (InputStream in = c.getInputStream(); OutputStream out = session.openWrite("app.apk", 0, -1)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                session.fsync(out);
            }
            Intent done = new Intent(a, InstallReceiver.class);
            PendingIntent pending = PendingIntent.getBroadcast(a, id, done,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            session.commit(pending.getIntentSender());
            handedOver = true;
        } finally {
            // A download that failed part-way: its half-written copy isn't left behind.
            if (!handedOver) { try { pi.abandonSession(id); } catch (Exception ignored) { } }
        }
    }

    private static HttpURLConnection open(String url) throws Exception {
        // GitHub release downloads redirect to another host; follow manually.
        for (int hops = 0; hops < 5; hops++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "HomeTablet/" + BuildConfig.VERSION_NAME);
            c.setRequestProperty("Accept", "application/vnd.github+json, application/octet-stream");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                url = c.getHeaderField("Location");
                c.disconnect();
                continue;
            }
            if (code >= 400) throw new Exception("HTTP " + code + " for " + url);
            return c;
        }
        throw new Exception("Too many redirects");
    }

    private static String get(String url) throws Exception {
        HttpURLConnection c = open(url);
        try { return MainActivity.readAll(c.getInputStream()); } finally { c.disconnect(); }
    }

    private static void toast(Context a, boolean show, String msg) {
        if (show) new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(a.getApplicationContext(), msg, Toast.LENGTH_LONG).show());
    }
}
