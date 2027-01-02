package com.hometablets.launcher;

import android.app.Application;

public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try { UpdateJob.schedule(this); } catch (Throwable ignored) { }
        try { UpdateAlarm.schedule(this); } catch (Throwable ignored) { }
        try { CheckIn.schedule(this, 5000); } catch (Throwable ignored) { }
    }
}
