package com.hometablets.launcher;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.util.Log;

import java.util.Calendar;

public class UpdateAlarm extends BroadcastReceiver {
    private static final String ACTION = "com.hometablets.launcher.CHECK_UPDATE";
    private static final int REQ = 7102;

    static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, 2);
        at.set(Calendar.MINUTE, 0);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DAY_OF_MONTH, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pending(c));
    }

    private static PendingIntent pending(Context c) {
        Intent i = new Intent(c, UpdateAlarm.class).setAction(ACTION);
        return PendingIntent.getBroadcast(c, REQ, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Context app = context.getApplicationContext();
        schedule(app);
        if (!ACTION.equals(intent.getAction())) return;

        final PendingResult pr = goAsync();
        PowerManager pm = app.getSystemService(PowerManager.class);
        final PowerManager.WakeLock wl = pm == null ? null
                : pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HomeTablet:update");
        if (wl != null) wl.acquire(10 * 60 * 1000L);
        Log.i("HomeTablet", "Nightly update check");
        Updater.check(app, false, () -> {
            if (wl != null && wl.isHeld()) { try { wl.release(); } catch (Exception ignored) { } }
            pr.finish();
        });
    }
}
