package com.hometablets.launcher;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Build;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends Activity {

    static final String PREFS = "tablet";
    private static final long UPDATE_EVERY_MS = 60 * 60 * 1000L;
    private static final long CORNER_HOLD_MS = 5000;
    private static final int CORNER_PX = 160;

    private static final Set<String> NATIVE_FETCH_HOSTS = new HashSet<>(Arrays.asList(
            "api.adsb.lol", "opendata.adsb.fi"));

    private static final String PHOTO_PATH = "/__tablet/photos/";

    private WebView web;
    private FrameLayout root;
    private float renderScale = 1f;
    private static MainActivity current;
    private Apps apps;
    private Car car;
    private boolean resumed;
    static volatile long lastTouchAt;
    static volatile boolean inFront;
    static volatile boolean timerGoing;
    private boolean keepPage;
    private String reloadOnReturn;
    private Bitmap leftPicture;
    private android.widget.ImageView cover;
    private final Runnable dropCover = this::dropCover;
    private android.content.BroadcastReceiver packageWatcher;
    private SharedPreferences prefs;
    private PhotoStore photos;
    private static PhotoServer photoServer;
    private static FamilyStore family;
    private String pendingScreen;
    private static final long PAGE_RESTART_WINDOW_MS = 2 * 60 * 1000L;
    private long lastPageRestart;
    private int pageRestarts;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable cornerHold = this::showAdminMenu;
    private final Runnable updateCheck = new Runnable() {
        @Override public void run() {
            Updater.alive(MainActivity.this);
            Updater.check(MainActivity.this, false);
            handler.postDelayed(this, UPDATE_EVERY_MS);
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        applyExtras(getIntent());

        current = this;
        photos = new PhotoStore(this);
        if (family == null) family = new FamilyStore(this);
        if (photoServer == null) {
            photoServer = new PhotoServer(this, photos, family, new PhotoServer.Listener() {
                @Override public void onPhotosChanged() { tell("tablet-photos"); }
                @Override public void onFamilyChanged(String what) {
                    tell("settings".equals(what) ? "tablet-family"
                            : "recipes".equals(what) ? "tablet-recipes"
                            : "events".equals(what) ? "tablet-events" : "tablet-notes");
                }
                @Override public void onShoppingAction(JSONObject action) {
                    MainActivity a = current;
                    if (a != null) a.runOnUiThread(() -> a.web.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('tablet-shopping',{detail:" + action + "}))", null));
                }
                private void tell(String event) {
                    MainActivity a = current;
                    if (a != null) a.runOnUiThread(() ->
                            a.web.evaluateJavascript("window.dispatchEvent(new Event('" + event + "'))", null));
                }
            });
            photoServer.start();
        }

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        WebView.setWebContentsDebuggingEnabled(usbDebugging());

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        configureWebView(web);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        renderScale = Math.max(1f, Math.min(2f, prefs.getFloat("renderScale", 1f)));
        root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (r - l != or - ol || b - t != ob - ot) root.post(this::applyRenderScale);
        });

        requestRuntimePermissions();
        Kiosk.applyPolicies(this);
        web.loadUrl(siteUrl());

        handler.postDelayed(updateCheck, 60 * 1000);

        apps = new Apps(this);
        packageWatcher = new android.content.BroadcastReceiver() {
            @Override public void onReceive(android.content.Context c, Intent i) { appsChanged(); }
        };
        android.content.IntentFilter pf = new android.content.IntentFilter();
        pf.addAction(Intent.ACTION_PACKAGE_ADDED);
        pf.addAction(Intent.ACTION_PACKAGE_REMOVED);
        pf.addAction(Intent.ACTION_PACKAGE_CHANGED);
        pf.addDataScheme("package");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(packageWatcher, pf, android.content.Context.RECEIVER_EXPORTED);
        else registerReceiver(packageWatcher, pf);

        car = new Car(this, () -> web.evaluateJavascript("window.dispatchEvent(new Event('tablet-car'))", null));
        car.start();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void applyRenderScale() {
        if (web == null || root == null) return;
        int w = root.getWidth(), h = root.getHeight();
        if (w <= 0 || h <= 0) return;
        float s = renderScale;
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.round(w / s), Math.round(h / s), Gravity.TOP | Gravity.START);
        web.setLayoutParams(lp);
        web.setPivotX(0f);
        web.setPivotY(0f);
        web.setScaleX(s);
        web.setScaleY(s);
    }

    private void applyRendererPriority(WebView w) {
        if (w == null) return;
        try {
            w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, !keepPage);
        } catch (Exception ignored) { }
    }

    private void configureWebView(WebView w) {
        w.setBackgroundColor(Color.BLACK);
        applyRendererPriority(w);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " HomeTablet/" + BuildConfig.VERSION_NAME);

        w.addJavascriptInterface(new NativeBridge(w), "TabletNative");

        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                cb.invoke(origin, true, false);
            }
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }
        });

        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri site = Uri.parse(siteBase());
                return !site.getHost().equals(req.getUrl().getHost());
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String path = req.getUrl().getPath();
                int at = path == null ? -1 : path.indexOf(PHOTO_PATH);
                if (at < 0) return null;
                String mediaId = path.substring(at + PHOTO_PATH.length());
                boolean still = mediaId.endsWith("/still");
                java.io.File f = still ? photos.still(mediaId.substring(0, mediaId.length() - 6)) : photos.file(mediaId);
                try {
                    String type = still ? "image/jpeg" : photos.contentType(mediaId);
                    long[] part = f == null || !type.startsWith("video/") ? null : PhotoServer.range(req.getRequestHeaders().get("Range"), f.length());
                    if (part != null) {
                        java.util.Map<String, String> h = new java.util.HashMap<>();
                        h.put("Accept-Ranges", "bytes");
                        h.put("Content-Range", "bytes " + part[0] + "-" + (f.length() - 1) + "/" + f.length());
                        return new WebResourceResponse(type, null, 206, "Partial Content", h, new java.io.FileInputStream(f));
                    }
                    if (f != null) return new WebResourceResponse(type, null, new java.io.FileInputStream(f));
                } catch (java.io.IOException ignored) { }
                return new WebResourceResponse("text/plain", null, 404, "Not Found",
                        java.util.Collections.emptyMap(), new java.io.ByteArrayInputStream(new byte[0]));
            }
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) handler.postDelayed(() -> web.loadUrl(siteUrl()), 15000);
            }
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                android.util.Log.w("HomeTablet", "Page process gone ("
                        + (detail.didCrash() ? "it crashed" : "Android closed it to free memory") + "); starting the screens again");
                handler.post(() -> { if (view == web) restartScreens(); });
                return true;
            }
        });
    }

    private void restartScreens() {
        if (isDestroyed()) return;
        long now = SystemClock.elapsedRealtime();
        if (now - lastPageRestart > PAGE_RESTART_WINDOW_MS) pageRestarts = 0;
        noteScreensClosed(this);
        lastPageRestart = now;
        pageRestarts++;

        WebView dead = web;
        String back = null;
        if (pageRestarts == 1) {
            try {
                String url = dead.getUrl();
                if (url != null && url.startsWith(siteBase())) back = url;
            } catch (Exception ignored) { }
        }
        int at = root.indexOfChild(dead);
        root.removeView(dead);
        dead.destroy();

        web = new WebView(this);
        configureWebView(web);
        root.addView(web, Math.max(at, 0),
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.post(this::applyRenderScale);
        if (!resumed) web.onPause();
        final String url = back != null ? back : siteUrl();
        if (!resumed && !keepPage) {
            reloadOnReturn = url;
            return;
        }
        handler.postDelayed(() -> { if (!isDestroyed()) web.loadUrl(url); }, pageRestarts > 2 ? 15000 : 300);
    }

    static void noteScreensClosed(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, MODE_PRIVATE);
        String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        int n = today.equals(p.getString("closedDay", "")) ? p.getInt("closedCount", 0) : 0;
        p.edit().putString("closedDay", today).putInt("closedCount", n + 1).apply();
    }

    static int screensClosedToday(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, MODE_PRIVATE);
        String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        return today.equals(p.getString("closedDay", "")) ? p.getInt("closedCount", 0) : 0;
    }

    static boolean onMeteredNetwork(Context c) {
        try {
            android.net.ConnectivityManager cm = c.getSystemService(android.net.ConnectivityManager.class);
            if (cm == null || cm.getActiveNetwork() == null) return true;
            return cm.isActiveNetworkMetered();
        } catch (Exception e) {
            return false;
        }
    }

    static boolean waitForWifi(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_MULTI_PROCESS);
        long now = System.currentTimeMillis();
        if (!onMeteredNetwork(c)) {
            p.edit().putLong("unmeteredAt", now).apply();
            return false;
        }
        return now - p.getLong("unmeteredAt", 0) < 3 * 24 * 60 * 60 * 1000L;
    }

    static boolean charging(Context c) {
        Intent b = c.registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        return b != null && b.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
    }

    JSONObject health() {
        JSONObject o = new JSONObject();
        try {
            o.put("app", BuildConfig.VERSION_NAME).put("android", Build.VERSION.RELEASE).put("webview", webViewVersion());
            ActivityManager am = getSystemService(ActivityManager.class);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            o.put("memTotalMb", mi.totalMem / 1048576).put("memFreeMb", mi.availMem / 1048576)
                    .put("memLowMb", mi.threshold / 1048576).put("memLow", mi.lowMemory);
            android.os.StatFs fs = new android.os.StatFs(android.os.Environment.getDataDirectory().getPath());
            o.put("storageFreeMb", fs.getAvailableBytes() / 1048576).put("storageTotalMb", fs.getTotalBytes() / 1048576);
            Intent b = registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int level = b.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100);
                o.put("battery", level < 0 ? -1 : Math.round(100f * level / scale)).put("charging", b.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0)
                        .put("batteryHotC", b.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
            }
            android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
            o.put("batterySaver", pm != null && pm.isPowerSaveMode());
            o.put("heat", pm != null && Build.VERSION.SDK_INT >= 29 ? pm.getCurrentThermalStatus() : 0);
            android.net.ConnectivityManager cm = getSystemService(android.net.ConnectivityManager.class);
            android.net.NetworkCapabilities nc = cm == null || cm.getActiveNetwork() == null ? null : cm.getNetworkCapabilities(cm.getActiveNetwork());
            o.put("online", nc != null && nc.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED))
                    .put("wifi", nc != null && nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI))
                    .put("metered", onMeteredNetwork(this))
                    .put("downKbps", nc == null ? 0 : nc.getLinkDownstreamBandwidthKbps());
            if (car != null) o.put("gps", car.status().optBoolean("gps"));
            o.put("closedToday", screensClosedToday(this)).put("upHours", Math.round(SystemClock.elapsedRealtime() / 360000.0) / 10.0);
        } catch (Exception ignored) { }
        return o;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (applyExtras(intent)) { reloadOnReturn = null; web.loadUrl(siteUrl()); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        current = this;
        resumed = true;
        inFront = true;
        hideSystemBars();
        web.onResume();
        if (reloadOnReturn != null) {
            String url = reloadOnReturn;
            reloadOnReturn = null;
            showCover();
            web.loadUrl(url);
        } else {
            forgetLeftPicture();
        }
        Kiosk.enterLockTask(this);
        handler.removeCallbacks(closeIdleApps);
        closeIdle(false);
        handler.postDelayed(closeIdleApps, CLOSE_IDLE_AFTER_MS);
    }

    private static final long CLOSE_IDLE_AFTER_MS = 10 * 60 * 1000L;
    private final Runnable closeIdleApps = () -> closeIdle(true);
    private void closeIdle(boolean allApps) {
        if (!inFront || "tom".equals(prefs.getString("profile", "family"))) return;
        new Thread(() -> {
            ActivityManager am = getSystemService(ActivityManager.class);
            if (am == null) return;
            java.util.List<String> pkgs = new java.util.ArrayList<>();
            pkgs.add("com.android.vending");
            if (allApps) pkgs.addAll(apps.allowed());
            for (String p : pkgs) {
                try { am.killBackgroundProcesses(p); } catch (Exception ignored) { }
            }
        }).start();
    }

    private void takeLeftPicture() {
        if (isFinishing() || root == null || cover != null) return;
        int w = root.getWidth() / 2, h = root.getHeight() / 2;
        if (w <= 0 || h <= 0) return;
        forgetLeftPicture();
        try {
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            PixelCopy.request(getWindow(), bmp, result -> {
                if (result == PixelCopy.SUCCESS && !resumed && leftPicture == null) leftPicture = bmp;
                else bmp.recycle();
            }, handler);
        } catch (Exception ignored) { }
    }

    private void forgetLeftPicture() {
        if (cover != null) return;
        if (leftPicture != null) leftPicture.recycle();
        leftPicture = null;
    }

    private void showCover() {
        if (leftPicture == null || cover != null) return;
        cover = new android.widget.ImageView(this);
        cover.setScaleType(android.widget.ImageView.ScaleType.FIT_XY);
        cover.setImageBitmap(leftPicture);
        cover.setClickable(true);
        root.addView(cover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        handler.postDelayed(dropCover, 10000);
    }

    private void dropCover() {
        handler.removeCallbacks(dropCover);
        if (cover != null) {
            root.removeView(cover);
            cover.setImageDrawable(null);
            cover = null;
        }
        if (leftPicture != null) { leftPicture.recycle(); leftPicture = null; }
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(closeIdleApps);
        takeLeftPicture();
        resumed = false;
        inFront = false;
        web.onPause();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (current == this) current = null;
        if (packageWatcher != null) unregisterReceiver(packageWatcher);
        if (car != null) car.stop();
        super.onDestroy();
    }

    private boolean usbDebugging() {
        return Settings.Global.getInt(getContentResolver(), Settings.Global.ADB_ENABLED, 0) == 1;
    }

    boolean applyTimeZone(String zone) {
        if (zone == null || !zone.matches("[A-Za-z_]+(/[A-Za-z0-9_+\\-]+)+")) return false;
        if (!java.util.Arrays.asList(java.util.TimeZone.getAvailableIDs()).contains(zone)) return false;
        if (java.util.TimeZone.getDefault().getID().equals(zone)) return true;
        if (!Kiosk.isOwner(this)) return false;
        try {
            android.app.admin.DevicePolicyManager dpm = getSystemService(android.app.admin.DevicePolicyManager.class);
            dpm.setGlobalSetting(Kiosk.admin(this), Settings.Global.AUTO_TIME_ZONE, "0");
            return dpm.setTimeZone(Kiosk.admin(this), zone);
        } catch (Throwable t) {
            return false;
        }
    }

    String siteBase() {
        String dev = usbDebugging() ? prefs.getString("devSite", null) : null;
        return dev != null ? dev : BuildConfig.SITE_URL;
    }

    String siteUrl() {
        String url = siteBase() + "?profile=" + Uri.encode(prefs.getString("profile", "family"));
        if (pendingScreen != null) {
            url += "#/" + pendingScreen;
            pendingScreen = null;
        }
        return url;
    }

    private boolean applyExtras(Intent intent) {
        if (intent == null) return false;
        boolean changed = false;
        boolean setupOverUsb = Settings.Global.getInt(getContentResolver(), Settings.Global.ADB_ENABLED, 0) == 1;
        if (!setupOverUsb) {
            String screen = intent.getStringExtra("screen");
            if (screen != null && screen.matches("[a-z]{1,20}")) { pendingScreen = screen; return true; }
            return false;
        }
        String profile = intent.getStringExtra("profile");
        if (profile != null && (profile.equals("family") || profile.equals("tom"))) {
            prefs.edit().putString("profile", profile).apply();
            changed = true;
        }
        String uploadKey = intent.getStringExtra("uploadKey");
        if (uploadKey != null && uploadKey.matches("[a-z0-9-]{6,32}")) prefs.edit().putString("uploadKey", uploadKey).apply();
        String screen = intent.getStringExtra("screen");
        if (screen != null && screen.matches("[a-z]{1,20}")) {
            pendingScreen = screen;
            changed = true;
        }
        String site = intent.getStringExtra("site");
        if (site != null && site.matches("http://(127\\.0\\.0\\.1|localhost):\\d{2,5}/")) {
            prefs.edit().putString("devSite", site).apply();
            changed = true;
        } else if ("off".equals(site)) {
            prefs.edit().remove("devSite").apply();
            changed = true;
        }
        String zone = intent.getStringExtra("timezone");
        if (zone != null && applyTimeZone(zone)) changed = true;
        String real = intent.getStringExtra("realapps");
        if ("on".equals(real) || "off".equals(real)) {
            try {
                JSONObject f = new JSONObject(prefs.getString("features", "{}"));
                f.put("apps", "on".equals(real));
                prefs.edit().putString("features", f.toString()).apply();
            } catch (Exception ignored) { }
            Kiosk.applyRealApps(this);
            if (apps != null) apps.forget();
            changed = true;
        }
        if ("page-crash".equals(intent.getStringExtra("test"))) {
            handler.postDelayed(() -> { if (web != null) web.loadUrl("chrome://crash"); }, 500);
        }
        return changed;
    }

    private void requestRuntimePermissions() {
        String[] perms = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.CAMERA };
        for (String p : perms) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(perms, 1);
                return;
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        lastTouchAt = SystemClock.elapsedRealtime();
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                if (e.getX() < CORNER_PX && e.getY() < CORNER_PX) handler.postDelayed(cornerHold, CORNER_HOLD_MS);
                break;
            case MotionEvent.ACTION_MOVE:
                if (e.getX() > CORNER_PX || e.getY() > CORNER_PX) handler.removeCallbacks(cornerHold);
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                handler.removeCallbacks(cornerHold);
                break;
        }
        return super.dispatchTouchEvent(e);
    }


    private void openPlayStore() {
        Kiosk.allowApps(this);
        Intent[] ways = {
                new Intent("com.google.android.finsky.VIEW_MY_DOWNLOADS"),
                getPackageManager().getLaunchIntentForPackage("com.android.vending"),
        };
        for (Intent store : ways) {
            if (store == null) continue;
            try {
                startActivity(store.setPackage("com.android.vending").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (Exception ignored) { }
        }
        Toast.makeText(this, "The Play Store isn't available on this tablet", Toast.LENGTH_LONG).show();
    }

    private void showAdminMenu() {
        String profile = prefs.getString("profile", "family");
        String[] items = {
                "Wi-Fi settings",
                "Switch to " + (profile.equals("tom") ? "Family" : "Tom's") + " screens",
                "Reload",
                "Check for app update",
                "Unlock tablet for 10 minutes",
                "Turn off kiosk mode permanently",
                "New photo upload code (old QR codes stop working)",
                "Apps screen: " + (featureOn("apps") ? "ON (tap to hide)" : "OFF (tap to show)"),
                "Camera: " + (featureOn("camera") ? "ON (tap to hide)" : "OFF (tap to show)"),
                "Tutorial: show again (for a new owner)",
                "Update or add apps (Play Store, 15 minutes)",
                "About: app " + BuildConfig.VERSION_NAME + (Kiosk.isOwner(this) ? ", kiosk on" : ", kiosk off")
                        + ", WebView " + webViewVersion() + ", tablet " + CheckIn.code(this),
        };
        new AlertDialog.Builder(this)
                .setTitle("Grown-up menu")
                .setItems(items, (d, which) -> {
                    switch (which) {
                        case 0:
                            Kiosk.pause(this, 10);
                            startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
                            break;
                        case 1:
                            prefs.edit().putString("profile", profile.equals("tom") ? "family" : "tom").apply();
                            Kiosk.enterLockTask(this);
                            web.loadUrl(siteUrl());
                            break;
                        case 2:
                            web.clearCache(false);
                            web.loadUrl(siteUrl());
                            break;
                        case 3:
                            Updater.check(this, true);
                            break;
                        case 4:
                            Kiosk.pause(this, 10);
                            Toast.makeText(this, "Unlocked for 10 minutes", Toast.LENGTH_LONG).show();
                            break;
                        case 5:
                            new AlertDialog.Builder(this)
                                    .setTitle("Turn off kiosk mode?")
                                    .setMessage("The tablet becomes a normal Android tablet again. To turn kiosk mode back on you need a factory reset and the USB setup.")
                                    .setPositiveButton("Turn off", (d2, w2) -> {
                                        Kiosk.removeOwner(this);
                                        Toast.makeText(this, "Kiosk mode is off", Toast.LENGTH_LONG).show();
                                    })
                                    .setNegativeButton("Cancel", null)
                                    .show();
                            break;
                        case 6:
                            PhotoServer.resetKey(this);
                            web.evaluateJavascript("window.dispatchEvent(new Event('tablet-photos'))", null);
                            Toast.makeText(this, "New QR code ready on the Add photos screen", Toast.LENGTH_LONG).show();
                            break;
                        case 7:
                            setFeature("apps", !featureOn("apps"));
                            break;
                        case 8:
                            setFeature("camera", !featureOn("camera"));
                            break;
                        case 9:
                            web.evaluateJavascript("localStorage.removeItem('welcome.done.v1');location.hash='#/welcome'", null);
                            Toast.makeText(this, "The tutorial will show until someone finishes it", Toast.LENGTH_LONG).show();
                            break;
                        case 10:
                            openPlayStore();
                            break;
                        default:
                            break;
                    }
                })
                .show();
    }

    boolean featureOn(String name) {
        try {
            JSONObject f = new JSONObject(prefs.getString("features", "{}"));
            if (f.has(name)) return f.getBoolean(name);
        } catch (Exception ignored) { }
        return !"tom".equals(prefs.getString("profile", "family"));
    }

    void setFeature(String name, boolean on) {
        try {
            JSONObject f = new JSONObject(prefs.getString("features", "{}"));
            f.put(name, on);
            prefs.edit().putString("features", f.toString()).apply();
        } catch (Exception ignored) { }
        if (name.equals("apps")) { applyRealAppsThenReload(); return; }
        web.loadUrl(siteUrl());
        Toast.makeText(this, "Camera" + (on ? " is now shown" : " is now hidden"), Toast.LENGTH_LONG).show();
    }

    private void applyRealAppsThenReload() {
        new Thread(() -> {
            Kiosk.applyRealApps(this);
            apps.forget();
            runOnUiThread(() -> { if (!isDestroyed()) web.loadUrl(siteUrl()); });
        }).start();
    }

    static String webViewVersion() {
        android.content.pm.PackageInfo p = WebView.getCurrentWebViewPackage();
        return p != null ? p.versionName : "unknown";
    }

    boolean openApp(String pkg) {
        if (pkg == null || !apps.isAllowed(pkg)) return false;
        Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
        if (launch == null) return false;
        Kiosk.allowApps(this);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(launch);
        } catch (Exception e) {
            return false;
        }
        return true;
    }

    private void notifyPhotos() {
        web.evaluateJavascript("window.dispatchEvent(new Event('tablet-photos'))", null);
    }

    private void appsChanged() {
        apps.forget();
        Kiosk.allowApps(this);
        web.evaluateJavascript("window.dispatchEvent(new Event('tablet-apps'))", null);
    }

    class NativeBridge {
        private final WebView owner;
        NativeBridge(WebView owner) { this.owner = owner; }

        @JavascriptInterface
        public String appList() { return apps.tiles().toString(); }

        @JavascriptInterface
        public boolean openApp(String pkg) {
            runOnUiThread(() -> MainActivity.this.openApp(pkg));
            return true;
        }

        @JavascriptInterface
        public void updateApps() {
            runOnUiThread(MainActivity.this::openPlayStore);
        }

        @JavascriptInterface
        public void openStore(String pkg) {
            runOnUiThread(() -> {
                if (pkg == null || !pkg.matches("[A-Za-z0-9_.]{3,120}")) { openPlayStore(); return; }
                Kiosk.allowApps(MainActivity.this);
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg))
                            .setPackage("com.android.vending").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) {
                    openPlayStore();
                }
            });
        }

        @JavascriptInterface
        public void screenChanged(String name) {
            runOnUiThread(() -> {
                if (cover != null) { handler.removeCallbacks(dropCover); handler.postDelayed(dropCover, 350); }
            });
        }

        @JavascriptInterface
        public String appVersion() { return BuildConfig.VERSION_NAME; }

        @JavascriptInterface
        public String photoList() { return photos.list().toString(); }

        @JavascriptInterface
        public String photoBase() { return PHOTO_PATH; }

        @JavascriptInterface
        public String uploadUrl() { return PhotoServer.uploadUrl(MainActivity.this); }

        @JavascriptInterface
        public boolean deletePhoto(String id) { return photos.delete(id); }

        @JavascriptInterface
        public boolean savePhoto(String base64, String caption) {
            try {
                String id = photos.saveMedia(base64, false, caption);
                android.util.Log.i("HomeTablet", "savePhoto saved " + id + " (" + base64.length() + " b64 chars)");
                runOnUiThread(MainActivity.this::notifyPhotos);
                return true;
            } catch (Exception e) { android.util.Log.w("HomeTablet", "savePhoto failed", e); return false; }
        }

        @JavascriptInterface
        public boolean saveVideo(String base64, String caption) {
            try {
                String id = photos.saveMedia(base64, true, caption);
                android.util.Log.i("HomeTablet", "saveVideo saved " + id + " (" + base64.length() + " b64 chars)");
                runOnUiThread(MainActivity.this::notifyPhotos);
                return true;
            } catch (Exception e) { android.util.Log.w("HomeTablet", "saveVideo failed", e); return false; }
        }

        @JavascriptInterface
        public String familySettings() { return family.settings().toString(); }

        @JavascriptInterface
        public boolean saveFamilySettings(String json) {
            try {
                JSONObject all = family.settings();
                JSONObject in = new JSONObject(json);
                for (java.util.Iterator<String> it = in.keys(); it.hasNext();) {
                    String k = it.next();
                    all.put(k, in.get(k));
                }
                family.saveSettings(all);
                runOnUiThread(() -> web.evaluateJavascript("window.dispatchEvent(new Event('tablet-family'))", null));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public int volume() {
            android.media.AudioManager am = getSystemService(android.media.AudioManager.class);
            int max = am == null ? 0 : am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
            return max <= 0 ? 0 : Math.round(100f * am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) / max);
        }

        @JavascriptInterface
        public void setVolume(int percent) {
            android.media.AudioManager am = getSystemService(android.media.AudioManager.class);
            if (am == null) return;
            int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
            int level = Math.round(max * Math.max(0, Math.min(100, percent)) / 100f);
            try { am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, level, 0); } catch (SecurityException ignored) { }
        }

        @JavascriptInterface
        public String timeZone() { return java.util.TimeZone.getDefault().getID(); }

        @JavascriptInterface
        public boolean setTimeZone(String zone) { return applyTimeZone(zone); }

        @JavascriptInterface
        public String network() {
            try {
                android.net.ConnectivityManager cm = getSystemService(android.net.ConnectivityManager.class);
                android.net.Network n = cm == null ? null : cm.getActiveNetwork();
                android.net.NetworkCapabilities caps = n == null ? null : cm.getNetworkCapabilities(n);
                if (caps == null) return "off";
                return caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED) ? "online" : "connected";
            } catch (Exception e) {
                return "off";
            }
        }

        @JavascriptInterface
        public void wifiSettings() {
            runOnUiThread(() -> {
                Kiosk.pause(MainActivity.this, 10);
                startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
            });
        }

        @JavascriptInterface
        public String carStatus() { return car == null ? "{}" : car.status().toString(); }

        @JavascriptInterface
        public String health() { return MainActivity.this.health().toString(); }

        @JavascriptInterface
        public boolean metered() { return onMeteredNetwork(MainActivity.this); }

        @JavascriptInterface
        public void bluetoothSettings() {
            runOnUiThread(() -> {
                Kiosk.pause(MainActivity.this, 10);
                startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            });
        }

        @JavascriptInterface
        public boolean openMaps(String to) {
            if (!apps.isAllowed(Car.MAPS)) return false;
            runOnUiThread(() -> Car.openMaps(MainActivity.this, to));
            return true;
        }

        @JavascriptInterface
        public String notes() { return family.notes().toString(); }

        @JavascriptInterface
        public String myRecipes() { return family.myRecipes().toString(); }

        @JavascriptInterface
        public String saveMyRecipe(String json) {
            try { return family.saveRecipe(new JSONObject(json)).toString(); }
            catch (Exception e) {
                try { return new JSONObject().put("error", String.valueOf(e.getMessage())).toString(); } catch (Exception x) { return "{}"; }
            }
        }

        @JavascriptInterface
        public boolean deleteMyRecipe(String id) {
            try { return family.deleteRecipe(id); } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public String drainEvents() {
            return family.drainEvents().toString();
        }

        @JavascriptInterface
        public boolean setShoppingList(String json) {
            try { family.saveShopping(json); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public String addNote(String who, String text, String photoBase64, String replyTo) {
            try {
                String photoId = null;
                if (photoBase64 != null && !photoBase64.isEmpty()) {
                    photoId = photos.saveMedia(photoBase64.replaceFirst("^data:[^,]+,", ""), false, "From the message board");
                    runOnUiThread(MainActivity.this::notifyPhotos);
                }
                String id = family.addNote(who, text, photoId, replyTo).optString("id");
                runOnUiThread(() -> web.evaluateJavascript("window.dispatchEvent(new Event('tablet-notes'))", null));
                return id;
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public boolean loveNote(String id) {
            try { return family.updateNote(id, new JSONObject().put("love", true)); } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void markNotesRead() {
            try { family.markAllRead(); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public boolean deleteNote(String id) {
            try { return family.deleteNote(id); } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void fetchCalendars(String callback) {
            if (callback == null || !callback.matches("[A-Za-z0-9_]{1,64}")) return;
            new Thread(() -> {
                String json = family.fetchCalendars().toString();
                String js = "window['" + callback + "']&&window['" + callback + "'](" + json + ")";
                runOnUiThread(() -> owner.evaluateJavascript(js, null));
            }, "calendars").start();
        }

        @JavascriptInterface
        public String features() { return prefs.getString("features", "{}"); }

        @JavascriptInterface
        public void setBrightness(float level) {
            runOnUiThread(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.screenBrightness = level < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, Math.min(1f, level));
                getWindow().setAttributes(lp);
            });
        }

        @JavascriptInterface
        public float renderScale() { return renderScale; }

        @JavascriptInterface
        public void setRenderScale(float scale) {
            float s = Math.max(1f, Math.min(2f, scale));
            prefs.edit().putFloat("renderScale", s).apply();
            runOnUiThread(() -> { renderScale = s; applyRenderScale(); });
        }

        @JavascriptInterface
        public boolean setRealApps(boolean on) {
            runOnUiThread(() -> setFeature("apps", on));
            return true;
        }

        @JavascriptInterface
        public void keepRunning(boolean on) {
            timerGoing = on;
            runOnUiThread(() -> { keepPage = on; applyRendererPriority(web); });
        }

        @JavascriptInterface
        public boolean restartTablet() {
            if (!resumed || !Kiosk.isOwner(MainActivity.this)) return false;
            if (SystemClock.elapsedRealtime() < 20 * 60 * 60 * 1000L) return false;
            try {
                getSystemService(android.app.admin.DevicePolicyManager.class).reboot(Kiosk.admin(MainActivity.this));
                return true;
            } catch (Exception e) {
                android.util.Log.w("HomeTablet", "Nightly restart refused: " + e);
                return false;
            }
        }

        @JavascriptInterface
        public void log(String msg) { android.util.Log.i("HomeTablet", "camera: " + msg); }

        @JavascriptInterface
        public void fetchText(String url, String callback) {
            if (callback == null || !callback.matches("[A-Za-z0-9_]{1,64}")) return;
            new Thread(() -> {
                boolean ok = false;
                String body;
                try {
                    Uri u = Uri.parse(url);
                    if (!"https".equals(u.getScheme()) || !NATIVE_FETCH_HOSTS.contains(u.getHost())) {
                        throw new SecurityException("host not allowed");
                    }
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(8000);
                    c.setReadTimeout(8000);
                    c.setRequestProperty("User-Agent", "HomeTablet/" + BuildConfig.VERSION_NAME);
                    int code = c.getResponseCode();
                    if (code >= 400) {
                        body = "HTTP " + code;
                    } else {
                        body = readAll(c.getInputStream());
                        ok = true;
                    }
                    c.disconnect();
                } catch (Exception ex) {
                    body = String.valueOf(ex.getMessage());
                }
                String js = "window['" + callback + "']&&window['" + callback + "'](" + ok + "," + JSONObject.quote(body) + ")";
                runOnUiThread(() -> owner.evaluateJavascript(js, null));
            }).start();
        }
    }

    static String readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        return out.toString("UTF-8");
    }
}
