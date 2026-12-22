package com.hometablets.cameras;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Keeps the chosen cameras watching for movement around the clock, and shows any camera live
 * when somebody asks. A red dot in the corner of the screen is lit whenever a camera is on.
 */
public class RecorderService extends Service {
    // A battery that is charged and warm all day can swell: stop at 45 °C, go on at 40 °C.
    private static final int HOT = 450, COOL = 400;
    private static final long CHECK_MS = 30_000;

    private static volatile String cameraStatus = "Off";
    private static volatile Uploader uploader;

    private final Handler main = new Handler(Looper.getMainLooper());
    private HandlerThread thread;
    private Handler handler;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;
    private View dot;
    // Only touched on the camera thread:
    private final List<Cam> cams = new ArrayList<>();
    private Live live;
    private String watched = ""; // the camera somebody looks at live
    private boolean hot, oneOnly;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("cameras", MODE_PRIVATE); }

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED && Settings.canDrawOverlays(c);
    }

    static String status() {
        Uploader u = uploader;
        return u == null ? cameraStatus : cameraStatus + u.status;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("rec", "Recording", NotificationManager.IMPORTANCE_LOW));
        startForeground(1, new Notification.Builder(this, "rec")
                .setContentTitle("Security camera is on")
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, SetupActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .build());
        // Never without the dot on the screen: no permission for it, no camera.
        if (!allowed(this)) { cameraStatus = "Not allowed yet"; stopSelf(); return START_NOT_STICKY; }
        if (thread == null) {
            try { begin(); } catch (Exception e) { cameraStatus = "Could not start: " + e.getMessage(); stopSelf(); return START_NOT_STICKY; }
        }
        return START_STICKY;
    }

    private void begin() throws Exception {
        SharedPreferences prefs = prefs(this);
        Server server = new Server(prefs);
        File working = new File(getFilesDir(), "working"), ready = new File(getFilesDir(), "ready");
        working.mkdirs();
        ready.mkdirs();
        File[] broken = working.listFiles(); // cut off by a restart: can't be played
        if (broken != null) for (File f : broken) f.delete();

        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HomeCamera:rec");
        wake.acquire();
        wifi = getApplicationContext().getSystemService(WifiManager.class).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "HomeCamera");
        wifi.acquire();
        addDot();

        cameraStatus = "Starting\n";
        thread = new HandlerThread("cameras");
        thread.start();
        handler = new Handler(thread.getLooper());
        String which = prefs.getString("which", "both");
        for (String name : new String[] { "front", "back" }) {
            Cam c = new Cam(this, name, working, ready, handler, this::failed);
            c.record = which.equals("both") || which.equals(name);
            cams.add(c);
        }
        uploader = new Uploader(ready, server);
        uploader.start();
        live = new Live(server, camera -> handler.post(() -> { watched = camera; arrange(); }));
        live.start();
        handler.post(this::check);
    }

    private void check() {
        Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int temp = battery == null ? 0 : battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0);
        hot = temp >= (hot ? COOL : HOT);
        for (Cam c : cams) c.check();
        arrange();
        handler.postDelayed(this::check, CHECK_MS);
    }

    /** Should this camera be on now? With room for one only, the one being watched goes first. */
    private boolean needed(Cam c) {
        if (hot) return false;
        if (c.name.equals(watched)) return true;
        if (!c.record) return false;
        return !oneOnly || (watched.isEmpty() && c == firstRecording());
    }

    private Cam firstRecording() { return cams.get(0).record ? cams.get(0) : cams.get(1); }

    private void arrange() {
        for (Cam c : cams) {
            c.live = c.name.equals(watched) ? live : null;
            if (c.isOpen() && !needed(c)) c.close();
        }
        for (Cam c : cams) if (needed(c)) c.open();
        report();
    }

    /** Many tablets can't run both cameras: opening the second one fails, or stops the first. */
    private void failed(Cam cam, boolean tooManyCameras) {
        Cam other = cams.get(0) == cam ? cams.get(1) : cams.get(0);
        boolean pushedOut = other.isOpen() && Math.abs(System.currentTimeMillis() - other.openedAt) < 15_000;
        if (!oneOnly && (pushedOut || (tooManyCameras && other.isOpen()))) {
            oneOnly = true;
            handler.post(this::arrange);
        }
        report(); // (any other failure: tried again at the next check)
    }

    private void report() {
        StringBuilder s = new StringBuilder();
        boolean any = false;
        for (Cam c : cams) {
            any |= c.isOpen();
            s.append(c.name).append(c.isSaving() ? ": saving a clip\n" : c.isOpen() ? ": on\n" : ": off\n");
        }
        if (!watched.isEmpty()) s.append("Being watched live: ").append(watched).append('\n');
        if (hot) s.append("Paused: the battery is too warm\n");
        if (oneOnly) s.append("This tablet runs one camera at a time\n");
        cameraStatus = s.toString();
        boolean on = any;
        main.post(() -> { if (dot != null) dot.setVisibility(on ? View.VISIBLE : View.GONE); });
    }

    private void addDot() {
        dot = new View(this);
        GradientDrawable round = new GradientDrawable();
        round.setShape(GradientDrawable.OVAL);
        round.setColor(0xFFFF3B30);
        round.setStroke(2, 0xFFFFFFFF); // (seen on any background)
        dot.setBackground(round);
        float dp = getResources().getDisplayMetrics().density;
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(Math.round(12 * dp), Math.round(12 * dp),
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.END;
        p.x = p.y = Math.round(8 * dp);
        getSystemService(WindowManager.class).addView(dot, p);
    }

    @Override
    public void onDestroy() {
        if (thread != null) {
            handler.removeCallbacksAndMessages(null);
            handler.post(() -> { for (Cam c : cams) c.close(); });
            thread.quitSafely();
            uploader.interrupt();
            live.interrupt();
            uploader = null;
            getSystemService(WindowManager.class).removeView(dot);
            dot = null;
            wake.release();
            wifi.release();
            cameraStatus = "Off";
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
