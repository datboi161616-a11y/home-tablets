package com.hometablets.launcher;

import android.app.Application;

/**
 * Runs before anything else in the app, in every process. Kept small on purpose: making sure
 * the two update safety nets are in place, so a newer app is fetched even if the screen itself
 * never manages to open (UpdateJob) and even if the tablet sits asleep unplugged (UpdateAlarm).
 */
public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try { UpdateJob.schedule(this); } catch (Throwable ignored) { /* never keep the app from starting */ }
        try { UpdateAlarm.schedule(this); } catch (Throwable ignored) { }
    }
}
