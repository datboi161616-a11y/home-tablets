package com.hometablets.launcher;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothA2dp;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

final class Car {
    static final String MAPS = "com.google.android.apps.maps";

    private final Context ctx;
    private final Runnable changed;
    private BluetoothA2dp a2dp;
    private BroadcastReceiver watcher;

    Car(Context ctx, Runnable changed) {
        this.ctx = ctx.getApplicationContext();
        this.changed = changed;
    }

    @SuppressLint("MissingPermission")
    void start() {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) return;
        try {
            adapter.getProfileProxy(ctx, new BluetoothProfile.ServiceListener() {
                @Override public void onServiceConnected(int profile, BluetoothProfile proxy) { a2dp = (BluetoothA2dp) proxy; changed.run(); }
                @Override public void onServiceDisconnected(int profile) { a2dp = null; }
            }, BluetoothProfile.A2DP);
        } catch (SecurityException ignored) { }
        watcher = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { changed.run(); }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED);
        f.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
        f.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
        if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(watcher, f, Context.RECEIVER_EXPORTED);
        else ctx.registerReceiver(watcher, f);
    }

    void stop() {
        if (watcher != null) { try { ctx.unregisterReceiver(watcher); } catch (Exception ignored) { } watcher = null; }
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter != null && a2dp != null) { try { adapter.closeProfileProxy(BluetoothProfile.A2DP, a2dp); } catch (Exception ignored) { } }
        a2dp = null;
    }

    @SuppressLint("MissingPermission")
    JSONObject status() {
        JSONObject o = new JSONObject();
        try {
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            JSONArray playing = new JSONArray(), paired = new JSONArray();
            String bt = "none";
            if (adapter != null) {
                try {
                    bt = adapter.isEnabled() ? "on" : "off";
                    if (adapter.isEnabled()) {
                        if (a2dp != null) for (BluetoothDevice d : a2dp.getConnectedDevices()) playing.put(device(d));
                        for (BluetoothDevice d : adapter.getBondedDevices()) {
                            BluetoothClass cls = d.getBluetoothClass();
                            paired.put(device(d).put("audio", cls != null && cls.getMajorDeviceClass() == BluetoothClass.Device.Major.AUDIO_VIDEO));
                        }
                    }
                } catch (SecurityException ignored) { }
            }
            o.put("bluetooth", bt).put("playing", playing).put("paired", paired);
            LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            boolean gps = ctx.getPackageManager().hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS);
            try { gps = gps && lm != null && lm.isProviderEnabled(LocationManager.GPS_PROVIDER); } catch (Exception e) { gps = false; }
            o.put("gps", gps);
            o.put("maps", ctx.getPackageManager().getLaunchIntentForPackage(MAPS) != null);
        } catch (Exception ignored) { }
        return o;
    }

    @SuppressLint("MissingPermission")
    private static JSONObject device(BluetoothDevice d) throws org.json.JSONException {
        String name = d.getName();
        return new JSONObject().put("name", name == null || name.isEmpty() ? "Bluetooth device" : name).put("address", d.getAddress());
    }

    static boolean openMaps(Activity a, String to) {
        try {
            Intent i = to == null || to.trim().isEmpty()
                    ? a.getPackageManager().getLaunchIntentForPackage(MAPS)
                    : new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(to.trim()))).setPackage(MAPS);
            if (i == null) return false;
            a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
