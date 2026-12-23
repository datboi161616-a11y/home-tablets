package com.hometablets.launcher.cameras;

import android.content.SharedPreferences;

import com.hometablets.launcher.BuildConfig;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Requests to the camera server, and only to it. */
class Server {
    private final String address, id, key;
    private final SSLSocketFactory tls;

    Server(SharedPreferences prefs) throws Exception {
        // This tablet's own id and key, made once; the camera page allows this pair.
        if (!prefs.contains("key")) prefs.edit().putString("id", random(8)).putString("key", random(24)).apply();
        id = prefs.getString("id", "");
        key = prefs.getString("key", "");
        String[] where = BuildConfig.CAMERA_SERVER.split(" "); // address and certificate fingerprint
        address = where[0];
        tls = only(where[1]);
    }

    private static String random(int bytes) {
        byte[] b = new byte[bytes];
        new java.security.SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    HttpsURLConnection open(String path) throws IOException {
        HttpsURLConnection c = (HttpsURLConnection) new URL(address + path).openConnection();
        c.setSSLSocketFactory(tls);
        c.setHostnameVerifier((host, session) -> true); // (the exact certificate was checked instead)
        c.setRequestProperty("X-Tablet", id);
        c.setRequestProperty("X-Key", key);
        c.setRequestProperty("X-Cam-Proto", "3"); // this app understands the resolution and live-sound fields
        c.setConnectTimeout(10_000);
        c.setReadTimeout(40_000); // (the Link's question stays open for 25 s)
        return c;
    }

    HttpsURLConnection put(String path, long length) throws IOException {
        HttpsURLConnection c = open(path);
        c.setRequestMethod("PUT");
        c.setDoOutput(true);
        c.setFixedLengthStreamingMode(length);
        return c;
    }

    /** The answer's text; reading it to the end lets the connection be used again. */
    static String answer(HttpsURLConnection c) throws IOException {
        if (c.getResponseCode() >= 300) throw new IOException("the server said no (" + c.getResponseCode() + ")");
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[1024];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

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
}
