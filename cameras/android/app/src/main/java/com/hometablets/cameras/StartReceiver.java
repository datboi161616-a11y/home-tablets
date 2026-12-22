package com.hometablets.cameras;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Carries on recording after the tablet restarts, if it was on. */
public class StartReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (RecorderService.prefs(c).getBoolean("on", false)) c.startForegroundService(new Intent(c, RecorderService.class));
    }
}
