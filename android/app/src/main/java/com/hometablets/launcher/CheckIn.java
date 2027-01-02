package com.hometablets.launcher;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.util.Log;

import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Locale;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

public class CheckIn extends BroadcastReceiver {
    private static final int REQ = 7103;
    private static final long EVERY_MS = 5 * 60 * 1000L;

    static void schedule(Context c, long delay) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null || BuildConfig.STATUS_SERVER.isEmpty()) return;
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + delay,
                PendingIntent.getBroadcast(c, REQ, new Intent(c, CheckIn.class),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    static String code(Context c) { return prefs(c).getString("id", "----").substring(0, 4).toUpperCase(Locale.ROOT); }

    @Override
    public void onReceive(Context context, Intent intent) {
        Context app = context.getApplicationContext();
        schedule(app, EVERY_MS);
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try { send(app); }
            catch (Exception e) { Log.w("HomeTablet", "Check-in failed: " + e); }
            finally { pr.finish(); }
        }).start();
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("checkin", Context.MODE_PRIVATE); }

    private static void send(Context app) throws Exception {
        SharedPreferences prefs = prefs(app);
        if (!prefs.contains("key")) prefs.edit().putString("id", random(8)).putString("key", random(24)).commit();
        String[] where = BuildConfig.STATUS_SERVER.split(" ");
        HttpsURLConnection c = (HttpsURLConnection) new URL(where[0] + "/checkin").openConnection();
        try {
            c.setSSLSocketFactory(only(where[1]));
            c.setHostnameVerifier((host, session) -> true);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setRequestMethod("POST");
            c.setRequestProperty("X-Tablet", prefs.getString("id", ""));
            c.setRequestProperty("X-Key", prefs.getString("key", ""));
            Log.i("HomeTablet", "Check-in: " + c.getResponseCode());
        } finally {
            c.disconnect();
        }
    }

    private static String random(int bytes) {
        byte[] b = new byte[bytes];
        new SecureRandom().nextBytes(b);
        return hex(b);
    }

    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder();
        for (byte b : bytes) s.append(String.format(Locale.ROOT, "%02x", b));
        return s.toString();
    }

    private static SSLSocketFactory only(String fingerprint) throws Exception {
        String want = fingerprint.replace(":", "").toLowerCase(Locale.ROOT);
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[] { new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException { throw new CertificateException(); }
            @Override public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                try {
                    if (!hex(MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded())).equals(want)) throw new CertificateException("not our server");
                } catch (NoSuchAlgorithmException e) { throw new CertificateException(e); }
            }
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        } }, null);
        return tls.getSocketFactory();
    }
}
