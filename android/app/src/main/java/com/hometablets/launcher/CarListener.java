package com.hometablets.launcher;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONObject;

/**
 * Lets the Car screen show what other apps are saying: the song that's playing (Android
 * only tells an app with "notification access" about other apps' music) and the next turn
 * from Maps' own directions notice. Nothing is kept or sent anywhere: the Car screen reads
 * it when it draws. Off until it's allowed once per screen, in Android's "Notification
 * access" list or over USB:
 *   adb shell cmd notification allow_listener com.hometablets.launcher/com.hometablets.launcher.CarListener
 */
public class CarListener extends NotificationListenerService {
    static volatile CarListener live;

    @Override public void onListenerConnected() { live = this; }
    @Override public void onListenerDisconnected() { live = null; }

    /** Maps' directions notice, as words: {title, text, sub}, or {} when nobody is being guided. */
    static JSONObject nav() {
        JSONObject o = new JSONObject();
        CarListener me = live;
        if (me == null) return o;
        try {
            for (StatusBarNotification sbn : me.getActiveNotifications()) {
                if (!Car.MAPS.equals(sbn.getPackageName()) || !sbn.isOngoing()) continue;
                Bundle x = sbn.getNotification().extras;
                String title = str(x.getCharSequence(Notification.EXTRA_TITLE));
                String text = str(x.getCharSequence(Notification.EXTRA_TEXT));
                if (title.isEmpty() && text.isEmpty()) continue;
                o.put("title", title).put("text", text).put("sub", str(x.getCharSequence(Notification.EXTRA_SUB_TEXT)));
                break;
            }
        } catch (Exception ignored) { }
        return o;
    }

    private static String str(CharSequence c) { return c == null ? "" : c.toString(); }
}
