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

final class Kiosk {
    private Kiosk() {}

    static boolean isOwner(Context c) {
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        return dpm != null && dpm.isDeviceOwnerApp(c.getPackageName());
    }

    static ComponentName admin(Context c) {
        return new ComponentName(c, AdminReceiver.class);
    }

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
        try { return dpm.setApplicationHidden(admin, pkg, hidden); } catch (Exception ignored) { return false; }
    }

    private static final Set<String> MAPS_MAY_NEED = new HashSet<>(Arrays.asList(
            "com.google.android.googlequicksearchbox", "com.google.android.apps.googleassistant",
            "com.android.hotwordenrollment.okgoogle", "com.android.hotwordenrollment.xgoogle"));
    private static final String PUT_AWAY_KEY = "putAway.v3";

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

    private static final String REAL_HIDDEN_KEY = "realAppsHidden";
    private static final String[] REAL_EXTRAS = { "com.android.vending", "com.google.android.tts" };

    static boolean realAppsOn(SharedPreferences prefs) {
        try {
            JSONObject f = new JSONObject(prefs.getString("features", "{}"));
            if (f.has("apps")) return f.getBoolean("apps");
        } catch (Exception ignored) { }
        return true;
    }

    static synchronized void applyRealApps(Context c) {
        if (!isOwner(c)) return;
        SharedPreferences prefs = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        ComponentName admin = admin(c);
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
            dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
                    | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);

            IntentFilter home = new IntentFilter(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, home, new ComponentName(a, MainActivity.class));

            dpm.setKeyguardDisabled(admin, true);
            dpm.setStatusBarDisabled(admin, true);
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7");

            try { dpm.setSystemUpdatePolicy(admin, null); } catch (Exception ignored) { }

            for (String p : new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.RECORD_AUDIO,
                    Manifest.permission.CAMERA }) {
                dpm.setPermissionGrantState(admin, pkg, p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
            if (android.os.Build.VERSION.SDK_INT >= 31) {
                dpm.setPermissionGrantState(admin, pkg, Manifest.permission.BLUETOOTH_CONNECT, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            }
        } catch (SecurityException e) {
            e.printStackTrace();
        }
    }

    static boolean locks(Context c) {
        return "tom".equals(c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).getString("profile", "family"));
    }

    static void allowApps(Context c) {
        if (!isOwner(c)) return;
        DevicePolicyManager dpm = c.getSystemService(DevicePolicyManager.class);
        try {
            dpm.setLockTaskPackages(admin(c), locks(c) ? new Apps(c).lockTaskPackages() : new String[0]);
        } catch (SecurityException e) {
            e.printStackTrace();
        }
    }

    static boolean isPaused(Context c) {
        return System.currentTimeMillis() < c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                .getLong("kioskPausedUntil", 0);
    }

    static void pause(Activity a, int minutes) {
        a.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit()
                .putLong("kioskPausedUntil", System.currentTimeMillis() + minutes * 60_000L).apply();
        if (isOwner(a)) {
            DevicePolicyManager dpm = a.getSystemService(DevicePolicyManager.class);
            dpm.setStatusBarDisabled(admin(a), false);
        }
        try { a.stopLockTask(); } catch (Exception ignored) { }
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try { if (!a.isDestroyed()) enterLockTask(a); } catch (Exception ignored) { }
        }, minutes * 60_000L + 2000);
    }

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
