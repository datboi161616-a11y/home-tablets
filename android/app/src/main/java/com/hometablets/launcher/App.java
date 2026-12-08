package com.hometablets.launcher;

import android.app.Application;

/**
 * Runs before anything else in the app, in every process. Kept to one job on purpose:
 * making sure the update safety net (UpdateJob) is asked for, so it is in place even if
 * the screen itself never manages to open.
 */
public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try { UpdateJob.schedule(this); } catch (Throwable ignored) { /* never keep the app from starting */ }
    }
}
