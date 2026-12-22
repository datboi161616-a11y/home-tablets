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
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.TextView;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Keeps the chosen cameras recording around the clock, with a red REC mark on the screen. */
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
    private TextView mark;
    // Only touched on the camera thread:
    private final List<Cam> cams = new ArrayList<>();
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
                .setContentTitle("Recording security video")
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, SetupActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .build());
        // Never without the mark on the screen: no permission for it, no recording.
        if (!allowed(this)) { cameraStatus = "Not allowed yet"; stopSelf(); return START_NOT_STICKY; }
        if (thread == null) begin();
        return START_STICKY;
    }

    private void begin() {
        SharedPreferences prefs = prefs(this);
        File working = new File(getFilesDir(), "working"), ready = new File(getFilesDir(), "ready");
        working.mkdirs();
        ready.mkdirs();
        File[] broken = working.listFiles(); // cut off by a restart: can't be played
        if (broken != null) for (File f : broken) f.delete();

        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HomeCamera:rec");
        wake.acquire();
        wifi = getApplicationContext().getSystemService(WifiManager.class).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "HomeCamera");
        wifi.acquire();
        showMark();

        cameraStatus = "Starting\n";
        thread = new HandlerThread("cameras");
        thread.start();
        handler = new Handler(thread.getLooper());
        String which = prefs.getString("which", "both");
        for (String name : new String[] { "front", "back" }) {
            if (which.equals("both") || which.equals(name)) cams.add(new Cam(this, name, working, ready, handler, this::failed));
        }
        handler.post(this::check);
        uploader = new Uploader(ready, prefs);
        uploader.start();
    }

    private void check() {
        Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int temp = battery == null ? 0 : battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0);
        hot = temp >= (hot ? COOL : HOT);
        for (Cam c : new ArrayList<>(cams)) {
            if (!hot) c.check();
            else if (c.isOpen()) c.close();
        }
        report();
        handler.postDelayed(this::check, CHECK_MS);
    }

    /** Many tablets can't run both cameras: opening the second one fails, or stops the first. */
    private void failed(Cam cam, boolean tooManyCameras) {
        if (cams.size() == 2) {
            Cam other = cams.get(0) == cam ? cams.get(1) : cams.get(0);
            boolean pushedOut = other.isOpen() && Math.abs(System.currentTimeMillis() - other.openedAt) < 15_000;
            if (tooManyCameras || pushedOut) {
                cams.remove(1).close(); // the back one
                oneOnly = true;
                handler.post(() -> { if (!hot) cams.get(0).open(); });
            }
        }
        report(); // (any other failure: tried again at the next check)
    }

    private void report() {
        StringBuilder s = new StringBuilder();
        boolean any = false;
        for (Cam c : cams) {
            any |= c.isRecording();
            s.append(c.name).append(c.isRecording() ? ": recording\n" : ": not recording\n");
        }
        if (hot) s.append("Paused: the battery is too warm\n");
        if (oneOnly) s.append("This tablet can't run both cameras at once: front only\n");
        cameraStatus = s.toString();
        boolean on = any;
        main.post(() -> { if (mark != null) mark.setText(on ? "● REC" : "○ camera off"); });
    }

    private void showMark() {
        mark = new TextView(this);
        mark.setText("● REC"); // (from before the first picture, never after it)
        mark.setTextColor(Color.WHITE);
        mark.setBackgroundColor(0xCCB00020);
        mark.setTextSize(13);
        mark.setPadding(16, 6, 16, 6);
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        getSystemService(WindowManager.class).addView(mark, p);
    }

    @Override
    public void onDestroy() {
        if (thread != null) {
            handler.removeCallbacksAndMessages(null);
            handler.post(() -> { for (Cam c : cams) c.close(); });
            thread.quitSafely();
            uploader.interrupt();
            uploader = null;
            getSystemService(WindowManager.class).removeView(mark);
            mark = null;
            wake.release();
            wifi.release();
            cameraStatus = "Off";
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
