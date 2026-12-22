package com.hometablets.cameras;

import android.content.SharedPreferences;
import android.util.Log;

import java.io.File;
import java.io.OutputStream;
import java.net.URL;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Arrays;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Sends finished clips to the server, oldest first, and deletes each once the server has it. */
class Uploader extends Thread {
    private static final long KEEP_BYTES = 3L << 30; // while the server is away: 3 GB, then the oldest go

    private final File ready;
    private final SharedPreferences prefs;
    volatile String status = "Nothing sent yet";

    Uploader(File ready, SharedPreferences prefs) {
        super("upload");
        this.ready = ready;
        this.prefs = prefs;
    }

    @Override
    public void run() {
        try {
            while (!isInterrupted()) {
                File[] clips = waiting();
                boolean ok = true;
                for (int i = 0; i < clips.length && ok; i++) ok = send(clips[i]);
                trim();
                Thread.sleep(ok ? 5_000 : 30_000);
            }
        } catch (InterruptedException e) {
            // stopped
        }
    }

    private File[] waiting() {
        File[] clips = ready.listFiles();
        if (clips == null) return new File[0];
        Arrays.sort(clips, (a, b) -> time(a).compareTo(time(b)));
        return clips;
    }

    private static String time(File f) { return f.getName().substring(f.getName().indexOf('_') + 1); }

    /**
     * The server has an address but no name, so no public certificate. It makes its own, and
     * this trusts exactly that one (its SHA-256 fingerprint) and nothing else.
     */
    private static SSLSocketFactory only(String fingerprint) throws Exception {
        String want = fingerprint.replaceAll("[^0-9A-Fa-f]", "").toLowerCase(java.util.Locale.ROOT);
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[] { new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException { throw new CertificateException(); }
            @Override public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                StringBuilder got = new StringBuilder();
                try {
                    for (byte b : MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded())) got.append(String.format("%02x", b));
                } catch (java.security.NoSuchAlgorithmException e) { throw new CertificateException(e); }
                if (!got.toString().equals(want)) throw new CertificateException("not our server");
            }
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        } }, null);
        return tls.getSocketFactory();
    }

    private SSLSocketFactory tls; // one for all clips, so the connection is reused

    private boolean send(File clip) {
        HttpsURLConnection c = null;
        try {
            if (tls == null) tls = only(prefs.getString("fingerprint", ""));
            String camera = clip.getName().substring(0, clip.getName().indexOf('_'));
            c = (HttpsURLConnection) new URL(prefs.getString("server", "") + "/upload/" + prefs.getString("name", "") + "/" + camera + "/" + time(clip)).openConnection();
            c.setSSLSocketFactory(tls);
            c.setHostnameVerifier((host, session) -> true); // (the exact certificate was checked instead)
            c.setRequestMethod("PUT");
            c.setRequestProperty("X-Key", prefs.getString("key", ""));
            c.setConnectTimeout(10_000);
            c.setReadTimeout(30_000);
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(clip.length());
            try (OutputStream out = c.getOutputStream()) { Files.copy(clip.toPath(), out); }
            int code = c.getResponseCode();
            if (code != 201) { status = "The server said no (" + code + ")"; return false; }
            clip.delete();
            status = "Last clip sent " + java.text.DateFormat.getTimeInstance().format(new java.util.Date());
            return true;
        } catch (Exception e) {
            Log.w("HomeCamera", "upload: " + e);
            status = "Can't reach the server; keeping clips here";
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void trim() {
        File[] clips = waiting();
        long total = 0;
        for (File f : clips) total += f.length();
        for (int i = 0; i < clips.length && total > KEEP_BYTES; i++) { total -= clips[i].length(); clips[i].delete(); }
    }
}
