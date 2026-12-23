package com.hometablets.launcher;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/**
 * Keeps the security camera running while another app is in front. Android won't let an app use
 * the camera from the background unless it runs a foreground service, and a foreground service
 * must post a notification — so this one does, as quietly as possible. On these kiosk tablets the
 * status bar is turned off and the shade can't be pulled down, so nobody ever sees it; the
 * notification is only there to satisfy Android. The service holds no camera itself: Cameras keeps
 * capturing on its own thread, and this service just makes that legal in the background.
 *
 * Started when our screen goes to the back (MainActivity.onPause), stopped when it returns.
 */
public class CameraService extends Service {
    static void start(Context c) {
        Intent i = new Intent(c, CameraService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, CameraService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("home", "Home", NotificationManager.IMPORTANCE_MIN));
        Notification n = new Notification.Builder(this, "home")
                .setContentTitle("Running")
                .setSmallIcon(R.drawable.ic_house)
                .build();
        // startForeground must be called within a few seconds or Android kills the whole app. On
        // Android 14+ the camera type can be refused (no CAMERA permission, or the camera isn't in
        // use yet when we're started from the background), so fall back to the "special use" type,
        // which needs no permission and always succeeds — the deadline is met and nothing crashes.
        // (Without a camera the background stream just won't run; there was nothing to run anyway.)
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA);
            else startForeground(7, n);
        } catch (RuntimeException e) {
            Log.w("HomeCamera", "camera foreground service: " + e);
            try {
                if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                else startForeground(7, n);
            } catch (RuntimeException e2) { stopSelf(); return START_NOT_STICKY; }
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
