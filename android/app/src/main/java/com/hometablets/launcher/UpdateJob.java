package com.hometablets.launcher;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/**
 * The safety net for updates: looks for a newer app every six hours on its own, apart from
 * the screen. The screen's own check (MainActivity) only starts a minute after the app
 * opens, so a version that crashed on opening could never fetch its fix, and every tablet
 * would be stuck on it. This job is started by Android, runs in a process of its own
 * (android:process=":update" in the manifest: the screen crashing doesn't take it down),
 * and is kept across restarts of the tablet.
 */
public class UpdateJob extends JobService {
    private static final int ID = 7101;
    private static final long EVERY_MS = 6 * 60 * 60 * 1000L;

    /** Ask Android to run it (once: it stays asked, through restarts and updates). */
    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null || js.getPendingJob(ID) != null) return;
        js.schedule(new JobInfo.Builder(ID, new ComponentName(c, UpdateJob.class))
                .setPeriodic(EVERY_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Updater.check(getApplicationContext(), false, () -> jobFinished(params, false));
        return true; // still working (on Updater's own thread) until it calls back
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true; // cut short (the Wi-Fi dropped): try again later
    }
}
