package com.hometablets.launcher;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A tiny web server on the tablet so phones on the same Wi-Fi can add photos.
 * The tablet shows a QR code with http://<tablet-ip>:8080/?k=<key>. The key is
 * random per tablet, so only someone who can see the tablet's screen can upload.
 *
 *   GET  /                 upload page (assets/upload.html)
 *   GET  /api/photos       list (JSON)
 *   GET  /api/photo/<id>   one photo
 *   POST /api/upload       raw image body; ?name=&caption=
 *   POST /api/delete       ?id=
 */
final class PhotoServer {
    static final int PORT = 8080;
    private static final String TAG = "HomeTablet";

    interface Listener {
        void onPhotosChanged();
        /** what: "settings", "notes" or "recipes" */
        void onFamilyChanged(String what);
        /** A tick or new item from the phone's shopping list (see FamilyStore.shoppingAction). */
        void onShoppingAction(JSONObject action);
    }

    private static final int MAX_JSON_BODY = 64 * 1024;

    private final Context ctx;
    private final PhotoStore store;
    private final FamilyStore family;
    private final Listener listener;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private ServerSocket server;
    private volatile boolean running;

    PhotoServer(Context ctx, PhotoStore store, FamilyStore family, Listener listener) {
        this.ctx = ctx.getApplicationContext();
        this.store = store;
        this.family = family;
        this.listener = listener;
    }

    /** Per-tablet upload key (stays the same unless reset). */
    static String key(Context c) {
        SharedPreferences p = c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        String k = p.getString("uploadKey", null);
        if (k == null) {
            k = PhotoStore.randomId(10);
            p.edit().putString("uploadKey", k).apply();
        }
        return k;
    }

    static void resetKey(Context c) {
        c.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().remove("uploadKey").apply();
    }

    /** e.g. http://192.168.1.23:8080/?k=abc..., or "" when not on Wi-Fi. */
    static String uploadUrl(Context c) {
        String ip = wifiIp();
        return ip == null ? "" : "http://" + ip + ":" + PORT + "/?k=" + key(c);
    }

    static String wifiIp() {
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) { }
        return null;
    }

    synchronized void start() {
        if (running) return;
        running = true;
        new Thread(() -> {
            try (ServerSocket s = new ServerSocket(PORT)) {
                server = s;
                while (running) {
                    Socket client = s.accept();
                    pool.execute(() -> handle(client));
                }
            } catch (Exception e) {
                if (running) Log.w(TAG, "Photo server stopped", e);
            }
            running = false;
        }, "photo-server").start();
    }

    synchronized void stop() {
        running = false;
        try { if (server != null) server.close(); } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------------ requests

    private void handle(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(60000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0];
            Uri uri = Uri.parse("http://x" + parts[1]);
            String path = uri.getPath() == null ? "/" : uri.getPath();

            Map<String, String> headers = new HashMap<>();
            String line;
            int headerLines = 0;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                if (++headerLines > 100) return; // a real phone sends ~15; refuse anything silly
                int c = line.indexOf(':');
                if (c > 0) headers.put(line.substring(0, c).trim().toLowerCase(Locale.US), line.substring(c + 1).trim());
            }

            if (path.equals("/favicon.ico")) { send(out, 404, "text/plain", "".getBytes()); return; }

            if (!key(ctx).equals(uri.getQueryParameter("k"))) {
                send(out, 403, "text/html; charset=utf-8", (
                        "<!doctype html><meta name=viewport content='width=device-width'>"
                        + "<body style='font:18px system-ui;padding:32px;text-align:center'>"
                        + "<h2>This link doesn’t work any more</h2><p>On the kitchen screen, open Photos, then Add photos, and scan the code there again.</p>").getBytes("UTF-8"));
                return;
            }

            if (method.equals("GET") && path.equals("/")) {
                send(out, 200, "text/html; charset=utf-8", readAsset("upload.html"));
            } else if (method.equals("GET") && path.equals("/api/photos")) {
                sendJson(out, 200, new JSONObject().put("photos", store.list()).put("max", PhotoStore.MAX_ITEMS));
            } else if (method.equals("GET") && path.startsWith("/api/photo/")) {
                String id = path.substring("/api/photo/".length());
                File f = store.file(id);
                String type = f == null ? "" : store.contentType(id);
                // ?w=320: a small copy for the phone's grid of the album. A phone otherwise
                // downloads every full-size photo just to draw thumbnails.
                int w = 0;
                try { w = Integer.parseInt(uri.getQueryParameter("w")); } catch (Exception e) { /* the picture itself */ }
                byte[] small = f != null && w >= 64 && w <= 1024 && type.startsWith("image/") ? smaller(f, w) : null;
                if (w > 0 && type.startsWith("video/")) { // its picture, never the whole clip
                    f = store.still(id);
                    type = "image/jpeg";
                }
                if (f == null) send(out, 404, "text/plain", "Not found".getBytes());
                else if (small != null) send(out, 200, "image/jpeg", small);
                else sendFile(out, f, type, headers.get("range"));
            } else if (method.equals("POST") && path.equals("/api/upload")) {
                long len = Long.parseLong(headers.getOrDefault("content-length", "0"));
                try {
                    String id = store.save(in, len, headers.getOrDefault("content-type", "").startsWith("video/"), uri.getQueryParameter("name"), uri.getQueryParameter("caption"));
                    sendJson(out, 200, new JSONObject().put("ok", true).put("id", id));
                    listener.onPhotosChanged();
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("POST") && path.equals("/api/delete")) {
                boolean ok = store.delete(uri.getQueryParameter("id"));
                sendJson(out, ok ? 200 : 404, new JSONObject().put("ok", ok));
                if (ok) listener.onPhotosChanged();
            // ---- tablet settings (family name, people, dates, calendar links) ----
            } else if (method.equals("GET") && path.equals("/api/settings")) {
                sendJson(out, 200, family.settings());
            } else if (method.equals("POST") && path.equals("/api/settings")) {
                try {
                    JSONObject saved = family.saveSettings(new JSONObject(readBody(in, headers)));
                    sendJson(out, 200, new JSONObject().put("ok", true).put("settings", saved));
                    listener.onFamilyChanged("settings");
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("GET") && path.equals("/api/calendar-check")) {
                sendJson(out, 200, FamilyStore.checkCalendar(uri.getQueryParameter("url")));
            // ---- message board notes ----
            } else if (method.equals("GET") && path.equals("/api/notes")) {
                sendJson(out, 200, new JSONObject().put("notes", family.notes()));
            } else if (method.equals("POST") && path.equals("/api/notes")) {
                try {
                    JSONObject b = new JSONObject(readBody(in, headers));
                    JSONObject n = family.addNote(b.optString("who"), b.optString("text"), b.optString("photo", null), b.optString("replyTo", null));
                    sendJson(out, 200, new JSONObject().put("ok", true).put("note", n));
                    listener.onFamilyChanged("notes");
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("GET") && path.equals("/api/recipes")) {
                sendJson(out, 200, new JSONObject().put("recipes", family.myRecipes()));
            } else if (method.equals("POST") && path.equals("/api/recipes")) {
                try {
                    JSONObject r = family.saveRecipe(new JSONObject(readBody(in, headers)));
                    sendJson(out, 200, new JSONObject().put("ok", true).put("recipe", r));
                    listener.onFamilyChanged("recipes");
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("POST") && path.equals("/api/recipes/delete")) {
                boolean ok = family.deleteRecipe(uri.getQueryParameter("id"));
                sendJson(out, ok ? 200 : 404, new JSONObject().put("ok", ok));
                if (ok) listener.onFamilyChanged("recipes");
            // ---- a calendar event added from a phone (waits for the web app, see FamilyStore) ----
            } else if (method.equals("POST") && path.equals("/api/events")) {
                try {
                    family.addEvent(new JSONObject(readBody(in, headers)));
                    sendJson(out, 200, new JSONObject().put("ok", true));
                    listener.onFamilyChanged("events");
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("GET") && path.equals("/api/shopping")) {
                sendJson(out, 200, family.shopping());
            } else if (method.equals("POST") && path.equals("/api/shopping")) {
                try {
                    JSONObject a = FamilyStore.shoppingAction(new JSONObject(readBody(in, headers)));
                    listener.onShoppingAction(a);
                    sendJson(out, 200, new JSONObject().put("ok", true));
                } catch (Exception e) {
                    sendJson(out, 400, new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())));
                }
            } else if (method.equals("POST") && path.equals("/api/notes/delete")) {
                boolean ok = family.deleteNote(uri.getQueryParameter("id"));
                sendJson(out, ok ? 200 : 404, new JSONObject().put("ok", ok));
                if (ok) listener.onFamilyChanged("notes");
            } else {
                send(out, 404, "text/plain", "Not found".getBytes());
            }
        } catch (Exception e) {
            Log.w(TAG, "Photo request failed", e);
        }
    }

    private static String readBody(InputStream in, Map<String, String> headers) throws Exception {
        int len = Integer.parseInt(headers.getOrDefault("content-length", "0"));
        if (len <= 0 || len > MAX_JSON_BODY) throw new Exception("Bad request size");
        byte[] buf = new byte[len];
        int got = 0;
        while (got < len) {
            int n = in.read(buf, got, len - got);
            if (n < 0) throw new Exception("Request cut off");
            got += n;
        }
        return new String(buf, "UTF-8");
    }

    private static String readLine(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 8192) throw new java.io.IOException("Header too long");
        }
        if (c == -1 && b.size() == 0) return null;
        return b.toString("UTF-8");
    }

    private byte[] readAsset(String name) throws java.io.IOException {
        try (InputStream in = ctx.getAssets().open(name)) {
            return MainActivity.readAll(in).getBytes("UTF-8");
        }
    }

    private static void sendJson(OutputStream out, int code, JSONObject body) throws java.io.IOException {
        send(out, code, "application/json", body.toString().getBytes("UTF-8"));
    }

    private static void send(OutputStream out, int code, String type, byte[] body) throws java.io.IOException {
        out.write(head(code, type, body.length).getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }

    /**
     * A copy of a photo about `w` pixels wide, turned the right way up, as a JPEG.
     * Null when the photo is small already or can't be read: the file itself is sent then.
     */
    private static byte[] smaller(File f, int w) {
        try {
            android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            android.graphics.BitmapFactory.decodeFile(f.getPath(), o);
            if (o.outWidth <= 0 || o.outWidth <= w * 2) return null;
            int sample = 1;
            while (o.outWidth / (sample * 2) >= w) sample *= 2;
            o = new android.graphics.BitmapFactory.Options();
            o.inSampleSize = sample;
            android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeFile(f.getPath(), o);
            if (b == null) return null;
            // Phones store a sideways photo with a note saying which way is up.
            int turn = 0;
            try {
                int way = new android.media.ExifInterface(f.getPath()).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1);
                turn = way == 6 ? 90 : way == 3 ? 180 : way == 8 ? 270 : 0;
            } catch (Exception e) { /* no note: as it is */ }
            if (turn != 0) {
                android.graphics.Matrix m = new android.graphics.Matrix();
                m.postRotate(turn);
                android.graphics.Bitmap turned = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
                if (turned != b) { b.recycle(); b = turned; }
            }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, bytes);
            b.recycle();
            return bytes.toByteArray();
        } catch (Throwable t) { // out of memory included: the file itself will do
            return null;
        }
    }

    /**
     * "bytes=100-199", "bytes=100-" or "bytes=-100" of a file this long: { first, last }.
     * Null for anything else (the whole file is sent then).
     */
    static long[] range(String header, long length) {
        if (header == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("bytes=(\\d{0,15})-(\\d{0,15})").matcher(header.trim());
        if (!m.matches() || (m.group(1).isEmpty() && m.group(2).isEmpty())) return null;
        long first, last = length - 1;
        if (m.group(1).isEmpty()) first = Math.max(0, length - Long.parseLong(m.group(2)));
        else {
            first = Long.parseLong(m.group(1));
            if (!m.group(2).isEmpty()) last = Math.min(last, Long.parseLong(m.group(2)));
        }
        return first <= last ? new long[] { first, last } : null;
    }

    /** The file, or the part of it that was asked for (an iPhone only plays a video it can get in parts). */
    private static void sendFile(OutputStream out, File f, String type, String wanted) throws java.io.IOException {
        long[] part = range(wanted, f.length());
        long left = part == null ? f.length() : part[1] - part[0] + 1;
        String more = "Accept-Ranges: bytes\r\n" + (part == null ? "" : "Content-Range: bytes " + part[0] + "-" + part[1] + "/" + f.length() + "\r\n");
        out.write(head(part == null ? 200 : 206, type, left, more).getBytes("UTF-8"));
        try (FileInputStream in = new FileInputStream(f)) {
            if (part != null) in.getChannel().position(part[0]);
            byte[] buf = new byte[65536];
            int n;
            while (left > 0 && (n = in.read(buf, 0, (int) Math.min(buf.length, left))) > 0) { out.write(buf, 0, n); left -= n; }
        }
        out.flush();
    }

    private static String head(int code, String type, long len) { return head(code, type, len, ""); }

    private static String head(int code, String type, long len, String more) {
        String status = code == 200 ? "OK" : code == 206 ? "Partial Content" : code == 400 ? "Bad Request" : code == 403 ? "Forbidden" : "Not Found";
        return "HTTP/1.1 " + code + " " + status + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + len + "\r\n"
                + more
                + "Cache-Control: no-store\r\n"
                + "Connection: close\r\n\r\n";
    }
}
