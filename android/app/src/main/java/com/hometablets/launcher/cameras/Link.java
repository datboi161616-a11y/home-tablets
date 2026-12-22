package com.hometablets.launcher.cameras;

import android.util.Log;

import java.io.OutputStream;
import java.util.function.BiConsumer;

import javax.net.ssl.HttpsURLConnection;

/**
 * Keeps one question open at the camera server: which camera should this tablet use, and is
 * anybody watching one live? The answer is "front,back" (uses the front one, somebody watches
 * the back one), "front," (nobody watches), "off," or "pending" (not allowed yet). While
 * somebody watches, it sends pictures.
 */
class Link extends Thread {
    private final Server server;
    private final BiConsumer<String, String> told;
    private byte[] picture;
    private String from;

    Link(Server server, BiConsumer<String, String> told) {
        super("camera link");
        this.server = server;
        this.told = told;
    }

    /** The newest picture; one that wasn't sent yet is dropped, so live never falls behind. */
    synchronized void offer(String camera, byte[] jpeg) { from = camera; picture = jpeg; notifyAll(); }

    @Override
    public void run() {
        String have = "", which = "", watch = "";
        while (!isInterrupted()) {
            try {
                byte[] jpeg = null;
                if (!watch.isEmpty()) {
                    synchronized (this) {
                        if (picture == null) wait(1000);
                        if (watch.equals(from)) jpeg = picture;
                        picture = null;
                    }
                }
                String next;
                if (jpeg != null) {
                    HttpsURLConnection c = server.put("/live/" + watch, jpeg.length);
                    try (OutputStream out = c.getOutputStream()) { out.write(jpeg); }
                    next = Server.answer(c);
                } else {
                    // (While somebody watches, no waiting: the next picture may be there any moment.)
                    next = Server.answer(server.open("/wait?have=" + (watch.isEmpty() ? have : "")));
                }
                if (isInterrupted()) return;
                if (next.equals(have)) continue;
                String[] parts = next.split(",", -1);
                which = parts.length == 2 ? parts[0] : "off";
                watch = parts.length == 2 ? parts[1] : "";
                have = next;
                told.accept(which, watch);
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                Log.w("HomeCamera", "link: " + e);
                // No server: nobody is watching, but the camera keeps doing what it did.
                if (!watch.isEmpty()) { watch = ""; told.accept(which, watch); }
                have = "";
                try { Thread.sleep(10_000); } catch (InterruptedException stop) { return; }
            }
        }
    }
}
