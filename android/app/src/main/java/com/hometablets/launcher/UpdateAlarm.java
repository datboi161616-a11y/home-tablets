package com.hometablets.launcher;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.util.Log;

import java.util.Calendar;

/**
 * Doze-proof nightly update check.
 *
 * Both existing ways a tablet looks for a newer app stop firing when it sits unplugged and
 * untouched: Android's Doze sleep defers UpdateJob (JobScheduler) for longer and longer,
 * sometimes days, and the screen's hourly timer (MainActivity) doesn't tick while the CPU is
 * asleep. So a tablet nobody charges can stay on an old version for a long time even with
 * Wi-Fi. (That's how a gift ended up stuck on an old version with no way to reach it.)
 *
 * This sets one alarm a night with setAndAllowWhileIdle, which Android honours even in Doze,
 * aimed at the quiet-hours install window (Updater installs between 1 and 5 a.m.), so a newer
 * app installs itself overnight whether or not anyone is using the tablet. It only RUNS the
 * check; whether to install is still Updater's decision, so this doesn't interrupt anyone.
 *
 * The alarm doesn't survive a restart, so it's re-armed on boot and whenever the app starts.
 */
public class UpdateAlarm extends BroadcastReceiver {
    private static final String ACTION = "com.hometablets.launcher.CHECK_UPDATE";
    private static final int REQ = 7102;

    /** Arm tonight's check. Idempotent: calling it again just moves the one alarm. */
    static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        // Next 2 a.m. local time: inside the 1-5 a.m. window with room to spare, so the check
        // still lands in it even if Doze lets the alarm slip a little late.
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, 2);
        at.set(Calendar.MINUTE, 0);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DAY_OF_MONTH, 1);
        // setAndAllowWhileIdle fires in Doze and needs no exact-alarm permission (we don't need
        // the minute to be exact, only that it happens).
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
        schedule(app); // tomorrow night (one-shot alarm; this also re-arms it after a restart)
        if (!ACTION.equals(intent.getAction())) return; // woke only for BOOT_COMPLETED: armed, done

        // Keep the CPU on and this process alive across the background check, then let go.
        final PendingResult pr = goAsync();
        PowerManager pm = app.getSystemService(PowerManager.class);
        final PowerManager.WakeLock wl = pm == null ? null
                : pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HomeTablet:update");
        if (wl != null) wl.acquire(10 * 60 * 1000L); // generous: a download + install, then released
        Log.i("HomeTablet", "Nightly update check");
        Updater.check(app, false, () -> {
            if (wl != null && wl.isHeld()) { try { wl.release(); } catch (Exception ignored) { } }
            pr.finish();
        });
    }
}
