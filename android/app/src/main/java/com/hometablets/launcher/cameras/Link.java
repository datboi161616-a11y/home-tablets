package com.hometablets.launcher.cameras;

import android.util.Log;

import java.io.OutputStream;

import javax.net.ssl.HttpsURLConnection;

/**
 * Keeps one question open at the camera server: which camera should this tablet use, is anybody
 * watching one live, and at what resolution. The answer is "front,back,high" (uses the front
 * one, somebody watches the back one, high resolution), "front,,low" (nobody watches), "off,,low"
 * or "pending" (not allowed yet). While somebody watches, it sends pictures.
 */
class Link extends Thread {
    /** The server's orders: which camera to use, which (if any) is being watched, and resolution. */
    interface Orders { void got(String which, String watch, String quality); }

    private final Server server;
    private final Orders told;
    private byte[] picture;
    private String from;

    Link(Server server, Orders told) {
        super("camera link");
        this.server = server;
        this.told = told;
    }

    /** The newest picture; one that wasn't sent yet is dropped, so live never falls behind. */
    synchronized void offer(String camera, byte[] jpeg) { from = camera; picture = jpeg; notifyAll(); }

    @Override
    public void run() {
        String have = "", which = "", watch = "", quality = "low";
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
                if (parts.length >= 3) { which = parts[0]; watch = parts[1]; quality = parts[2]; }
                else if (parts.length == 2) { which = parts[0]; watch = parts[1]; quality = "low"; }
                else { which = "off"; watch = ""; quality = "low"; } // "pending" or anything odd
                have = next;
                told.got(which, watch, quality);
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                Log.w("HomeCamera", "link: " + e);
                // No server: nobody is watching, but the camera keeps doing what it did.
                if (!watch.isEmpty()) { watch = ""; told.got(which, watch, quality); }
                have = "";
                try { Thread.sleep(10_000); } catch (InterruptedException stop) { return; }
            }
        }
    }
}
