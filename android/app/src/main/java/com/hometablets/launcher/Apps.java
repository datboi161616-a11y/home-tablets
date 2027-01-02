package com.hometablets.launcher;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

final class Apps {
    static final Map<String, String> SUGGESTED = new LinkedHashMap<>();
    static {
        SUGGESTED.put("com.google.android.youtube", "YouTube");
        SUGGESTED.put("com.google.android.apps.youtube.kids", "YouTube Kids");
        SUGGESTED.put("com.spotify.music", "Spotify");
        SUGGESTED.put("com.google.android.apps.maps", "Maps");
        SUGGESTED.put("com.stremio.one", "Stremio");
        SUGGESTED.put("com.netflix.mediaclient", "Netflix");
        SUGGESTED.put("com.disney.disneyplus", "Disney+");
        SUGGESTED.put("com.amazon.avod.thirdpartyclient", "Prime Video");
        SUGGESTED.put("com.pandora.android", "Pandora");
        SUGGESTED.put("com.audible.application", "Audible");
        SUGGESTED.put("com.amazon.kindle", "Kindle");
        SUGGESTED.put("us.zoom.videomeetings", "Zoom");
        SUGGESTED.put("com.google.android.apps.tachyon", "Google Meet");
        SUGGESTED.put("com.whatsapp", "WhatsApp");
        SUGGESTED.put("com.facebook.orca", "Messenger");
    }

    private static final Set<String> HIDDEN = new HashSet<>(Arrays.asList(
            "com.android.settings", "com.android.vending", "com.google.android.gms",
            "com.android.documentsui", "com.android.stk"));

    private final Context ctx;
    private final SharedPreferences prefs;
    private final Map<String, String> iconCache = new HashMap<>();

    Apps(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        this.prefs = ctx.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
    }

    private Map<String, String> installedKept;
    private Set<String> userInstalledKept;

    synchronized void forget() {
        installedKept = null;
        userInstalledKept = null;
    }

    synchronized Map<String, String> installed() {
        if (installedKept != null) return new LinkedHashMap<>(installedKept);
        PackageManager pm = ctx.getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> found = pm.queryIntentActivities(main, 0);
        Map<String, String> out = new LinkedHashMap<>();
        for (ResolveInfo r : found) {
            String pkg = r.activityInfo.packageName;
            if (pkg.equals(ctx.getPackageName()) || HIDDEN.contains(pkg)) continue;
            out.put(pkg, String.valueOf(r.loadLabel(pm)));
        }
        installedKept = out;
        return new LinkedHashMap<>(out);
    }

    private Set<String> setting(String key) {
        return new HashSet<>(prefs.getStringSet(key, new HashSet<>()));
    }

    private synchronized Set<String> userInstalled() {
        if (userInstalledKept != null) return userInstalledKept;
        PackageManager pm = ctx.getPackageManager();
        Set<String> out = new HashSet<>();
        for (String pkg : installed().keySet()) {
            try {
                int flags = pm.getApplicationInfo(pkg, 0).flags;
                if ((flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) == 0) out.add(pkg);
            } catch (PackageManager.NameNotFoundException ignored) { }
        }
        userInstalledKept = out;
        return out;
    }

    List<String> allowed() {
        Map<String, String> inst = installed();
        Set<String> on = setting("appsOn"), off = setting("appsOff");
        Set<String> mine = userInstalled();
        List<String> out = new ArrayList<>();
        for (String pkg : SUGGESTED.keySet()) if (inst.containsKey(pkg) && !off.contains(pkg)) out.add(pkg);
        for (String pkg : inst.keySet()) if ((mine.contains(pkg) || on.contains(pkg)) && !off.contains(pkg) && !out.contains(pkg)) out.add(pkg);
        return out;
    }

    boolean isAllowed(String pkg) {
        return allowed().contains(pkg);
    }

    JSONArray tiles() {
        Map<String, String> inst = installed();
        JSONArray out = new JSONArray();
        for (String pkg : allowed()) {
            try {
                out.put(new JSONObject().put("pkg", pkg).put("label", inst.get(pkg)).put("icon", icon(pkg)));
            } catch (Exception ignored) { }
        }
        return out;
    }

    String icon(String pkg) {
        String cached = iconCache.get(pkg);
        if (cached != null) return cached;
        try {
            Drawable d = ctx.getPackageManager().getApplicationIcon(pkg);
            Bitmap b = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            d.setBounds(0, 0, 128, 128);
            d.draw(c);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
            b.recycle();
            String url = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            iconCache.put(pkg, url);
            return url;
        } catch (Exception e) {
            return "";
        }
    }

    String[] lockTaskPackages() {
        List<String> pkgs = new ArrayList<>(Arrays.asList(ctx.getPackageName(), "com.android.settings", "com.android.systemui",
                "com.android.vending", "com.google.android.gms", "com.google.android.gsf"));
        pkgs.addAll(allowed());
        return pkgs.toArray(new String[0]);
    }
}
