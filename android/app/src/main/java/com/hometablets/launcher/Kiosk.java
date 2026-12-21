package com.hometablets.launcher;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.provider.Settings;

import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Kiosk mode. Only active once the app is "device owner", which is set once per
 * tablet over USB:  adb shell dpm set-device-owner com.hometablets.launcher/.AdminReceiver
 * Undo from the grown-up menu ("Turn off kiosk mode") or with a factory reset.
 */
final class Kiosk {
    private Kiosk() {}

    static boolean isOwner(Context c) {
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        return dpm != null && dpm.isDeviceOwnerApp(c.getPackageName());
    }

    static ComponentName admin(Context c) {
        return new ComponentName(c, AdminReceiver.class);
    }

    // Built-in apps the screens never use, which ran (and were closed and started again) all
    // day in the background on 2 GB: the same lists the USB setup switches off
    // (setup/setup-tablet.ps1). Tablets set up before those lists were there get them from
    // here, without a USB cable. Lenovo's built-in Alexa on every tablet; the Google and
    // Lenovo extras on the kitchen screens only. YouTube, Maps, the Play Store, Chrome, the
    // keyboard and the voice for directions stay.
    private static final String[] UNUSED_EVERYWHERE = {
            "amazon.speech.sim", "com.lenovo.smart_tab_m10_alexa", "com.amazon.dee.app" };
    private static final String[] UNUSED_IN_KITCHENS = {
            "com.google.android.apps.docs", "com.google.android.gm", "com.google.android.videos",
            "com.google.android.calendar", "com.google.android.apps.photos", "com.google.android.apps.youtube.music",
            "com.google.android.apps.wellbeing", "com.google.android.googlequicksearchbox", "com.google.android.apps.googleassistant",
            "com.android.hotwordenrollment.okgoogle", "com.android.hotwordenrollment.xgoogle", "com.google.android.apps.restore",
            "com.google.android.feedback", "com.tblenovo.whatsnewclient", "com.tblenovo.lenovotips", "com.tblenovo.kidslauncher",
            "cn.sinoangel.color", "cn.sinoangel.kidcamera", "cn.sinoangel.monsterclass", "com.microsoft.bing.wallpapers" };
    private static final String HIDDEN_KEY = "unusedHidden.v2";

    /**
     * Version 1.46 put the apps above away. The morning after, Google Maps on the kitchen
     * screen wouldn't finish loading; until it is known whether one of them is the reason,
     * every one of them is back (once per tablet; cheap to call). The USB setup still switches
     * them off on new tablets, as it has since 11 December.
     */
    static void bringBackHidden(Context c) {
        if (!isOwner(c)) return;
        android.content.SharedPreferences prefs = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean(HIDDEN_KEY, false)) return;
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(c);
        for (String p : UNUSED_EVERYWHERE) setHidden(dpm, admin, p, false);
        for (String p : UNUSED_IN_KITCHENS) setHidden(dpm, admin, p, false);
        prefs.edit().putBoolean(HIDDEN_KEY, true).remove("unusedHidden.v1").apply();
    }

    private static boolean setHidden(DevicePolicyManager dpm, ComponentName admin, String pkg, boolean hidden) {
        try { return dpm.setApplicationHidden(admin, pkg, hidden); } catch (Exception ignored) { return false; } // (not on this tablet)
    }

    // The ones above that Google Maps might lean on (voice, the Google app). They were among
    // what 1.46 put away the night before Maps wouldn't load; until a drive with them away
    // proves them innocent, they go only with "Real apps" switched off (Maps goes then too).
    private static final Set<String> MAPS_MAY_NEED = new HashSet<>(Arrays.asList(
            "com.google.android.googlequicksearchbox", "com.google.android.apps.googleassistant",
            "com.android.hotwordenrollment.okgoogle", "com.android.hotwordenrollment.xgoogle"));
    private static final String PUT_AWAY_KEY = "putAway.v3";

    /**
     * Puts the unused built-in apps away again (Alexa everywhere; Gmail, Drive, Photos and the
     * Lenovo extras on kitchen screens), apart from the ones Maps might need. Once per tablet
     * and profile; a switch to the flight deck brings the kitchen ones back.
     */
    static void putAwayUnused(Context c) {
        if (!isOwner(c)) return;
        SharedPreferences prefs = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        String profile = prefs.getString("profile", "family");
        if (profile.equals(prefs.getString(PUT_AWAY_KEY, ""))) return;
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(c);
        boolean kitchen = !"tom".equals(profile);
        for (String p : UNUSED_EVERYWHERE) setHidden(dpm, admin, p, true);
        for (String p : UNUSED_IN_KITCHENS) if (!MAPS_MAY_NEED.contains(p)) setHidden(dpm, admin, p, kitchen);
        prefs.edit().putString(PUT_AWAY_KEY, profile).apply();
    }

    // ---- "Real apps (experimental)" (Settings → Extra apps; the "apps" feature) ----
    // On: YouTube, Maps, Spotify, the Play Store... as before. Off (kitchen screens only): every
    // one of them is put away in Android itself, so none of them runs or holds memory. Put
    // away, not removed: each comes back as it was, signed in, when the switch is on again.
    private static final String REAL_HIDDEN_KEY = "realAppsHidden";
    private static final String[] REAL_EXTRAS = { "com.android.vending", "com.google.android.tts" };

    /** Is "Real apps" on? (Stored with the other features; on unless switched off.) */
    static boolean realAppsOn(SharedPreferences prefs) {
        try {
            JSONObject f = new JSONObject(prefs.getString("features", "{}"));
            if (f.has("apps")) return f.getBoolean("apps");
        } catch (Exception ignored) { }
        return true;
    }

    /** Puts the real apps away or brings them back, to match the switch (cheap to repeat). */
    static synchronized void applyRealApps(Context c) {
        if (!isOwner(c)) return;
        SharedPreferences prefs = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(c);
        // (What was put away is remembered: Android no longer lists a hidden app, so it
        // couldn't be found again to bring it back.)
        Set<String> hidden = new HashSet<>(prefs.getStringSet(REAL_HIDDEN_KEY, new HashSet<>()));
        boolean off = !"tom".equals(prefs.getString("profile", "family")) && !realAppsOn(prefs);
        if (!off) {
            if (hidden.isEmpty()) return;
            for (String p : hidden) setHidden(dpm, admin, p, false);
            prefs.edit().remove(REAL_HIDDEN_KEY).apply();
            return;
        }
        Set<String> put = new HashSet<>(new Apps(c).allowed());
        put.addAll(Arrays.asList(REAL_EXTRAS));
        put.addAll(MAPS_MAY_NEED);
        for (String p : put) if (!hidden.contains(p) && setHidden(dpm, admin, p, true)) hidden.add(p);
        prefs.edit().putStringSet(REAL_HIDDEN_KEY, hidden).apply();
    }

    /** Lock-down settings, re-applied on every start (cheap and idempotent). */
    static void applyPolicies(Activity a) {
        if (!isOwner(a)) return;
        DevicePolicyManager dpm = a.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(a);
        String pkg = a.getPackageName();
        try {
            allowApps(a);
            bringBackHidden(a);
            putAwayUnused(a);
            applyRealApps(a);
            // Keep the power menu, and the Home button so other apps (YouTube...) lead back here.
            dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
                    | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);

            // Always our app as the home screen.
            IntentFilter home = new IntentFilter(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, home, new ComponentName(a, MainActivity.class));

            dpm.setKeyguardDisabled(admin, true);     // no lock screen
            dpm.setStatusBarDisabled(admin, true);    // no pull-down shade
            // Screen stays on while charging (AC | USB | wireless).
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7");

            // (1.44-1.46 asked Android to hold its own system updates until 2-4 a.m. Undone with
            // the hidden apps, after Maps misbehaved the morning after: Android's own way again.)
            try { dpm.setSystemUpdatePolicy(admin, null); } catch (Exception ignored) { }

            for (String p : new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.RECORD_AUDIO,
                    Manifest.permission.CAMERA }) {
                dpm.setPermissionGrantState(admin, pkg, p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
            // Newer Android asks before an app may see Bluetooth devices (the Car screen); the tablets' Android 10 doesn't.
            if (android.os.Build.VERSION.SDK_INT >= 31) {
                dpm.setPermissionGrantState(admin, pkg, Manifest.permission.BLUETOOTH_CONNECT, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
        } catch (SecurityException e) {
            e.printStackTrace();
        }
    }

    /**
     * Only Tom's flight deck is locked to this app. The kitchen screens are not: locked, Home
     * did nothing inside Maps or YouTube (somebody had to restart the tablet to get back), and
     * Android never lets an app float (Maps directions over the screens) while a screen is
     * locked. Unlocked, Home still always comes back here: this app stays the home screen
     * (addPersistentPreferredActivity), and the pull-down shade stays off.
     */
    static boolean locks(Context c) {
        return "tom".equals(c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getString("profile", "family"));
    }

    /** Which apps may run in kiosk mode: ours, Settings, the Play Store and the household's apps. */
    static void allowApps(Context c) {
        if (!isOwner(c)) return;
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        try {
            // (Not locked: no list, so this app isn't locked by itself as it starts.)
            dpm.setLockTaskPackages(admin(c), locks(c) ? new Apps(c).lockTaskPackages() : new String[0]);
        } catch (SecurityException e) {
            e.printStackTrace();
        }
    }

    static boolean isPaused(Context c) {
        return System.currentTimeMillis() < c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getLong("kioskPausedUntil", 0);
    }

    /** Temporarily lets a grown-up leave the app (e.g. to set up Wi-Fi). */
    static void pause(Activity a, int minutes) {
        a.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit()
                .putLong("kioskPausedUntil", System.currentTimeMillis() + minutes * 60_000L).apply();
        if (isOwner(a)) {
            DevicePolicyManager dpm = a.getSystemService(DevicePolicyManager.class);
            dpm.setStatusBarDisabled(admin(a), false);
        }
        try { a.stopLockTask(); } catch (Exception ignored) { }
        // Locked again when the time is up. (It used to lock only the next time the screen came
        // back to the front after that: somebody back from Wi-Fi settings within the ten
        // minutes left it unlocked, pull-down shade and all, until some later moment.)
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try { if (!a.isDestroyed()) enterLockTask(a); } catch (Exception ignored) { }
        }, minutes * 60_000L + 2000);
    }

    /** Gives the tablet back to normal Android (grown-up menu → Turn off kiosk mode). */
    @SuppressWarnings("deprecation")
    static void removeOwner(Activity a) {
        if (!isOwner(a)) return;
        DevicePolicyManager dpm = a.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(a);
        try { a.stopLockTask(); } catch (Exception ignored) { }
        dpm.setStatusBarDisabled(admin, false);
        dpm.setKeyguardDisabled(admin, false);
        dpm.clearPackagePersistentPreferredActivities(admin, a.getPackageName());
        dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "0");
        // An ordinary tablet again: the apps 1.46 put away come back.
        for (String p : UNUSED_EVERYWHERE) setHidden(dpm, admin, p, false);
        for (String p : UNUSED_IN_KITCHENS) setHidden(dpm, admin, p, false);
        SharedPreferences prefs = a.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        for (String p : prefs.getStringSet(REAL_HIDDEN_KEY, new HashSet<>())) setHidden(dpm, admin, p, false);
        prefs.edit().remove(HIDDEN_KEY).remove("unusedHidden.v1").remove(PUT_AWAY_KEY).remove(REAL_HIDDEN_KEY).apply();
        dpm.clearDeviceOwnerApp(a.getPackageName());
    }

    static void enterLockTask(Activity a) {
        if (!isOwner(a) || isPaused(a)) return;
        ActivityManager am = a.getSystemService(ActivityManager.class);
        if (!locks(a)) {
            // The shade goes off again after "Unlock for 10 minutes" (cheap to repeat).
            try { a.getSystemService(DevicePolicyManager.class).setStatusBarDisabled(admin(a), true); } catch (Exception ignored) { }
            if (am != null && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE) {
                allowApps(a);
                try { a.stopLockTask(); } catch (Exception ignored) { }
            }
            return;
        }
        if (am != null && am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) {
            applyPolicies(a);
            try { a.startLockTask(); } catch (Exception e) { e.printStackTrace(); }
        }
    }
}
