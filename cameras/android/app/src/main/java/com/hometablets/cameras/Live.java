package com.hometablets.cameras;

import android.util.Log;

import java.io.OutputStream;
import java.util.function.Consumer;

import javax.net.ssl.HttpsURLConnection;

/**
 * Live view. Asks the server whether anybody wants to watch (the question stays open until
 * somebody does), and then sends pictures until nobody does.
 */
class Live extends Thread {
    private final Server server;
    private final Consumer<String> wanted; // told "front", "back" or ""
    private byte[] picture;
    private String from;

    Live(Server server, Consumer<String> wanted) {
        super("live");
        this.server = server;
        this.wanted = wanted;
    }

    /** The newest picture; one that wasn't sent yet is dropped, so live never falls behind. */
    synchronized void offer(String camera, byte[] jpeg) { from = camera; picture = jpeg; notifyAll(); }

    @Override
    public void run() {
        String camera = "";
        while (!isInterrupted()) {
            try {
                String next;
                byte[] jpeg = null;
                if (!camera.isEmpty()) {
                    synchronized (this) {
                        if (picture == null) wait(1000);
                        if (camera.equals(from)) jpeg = picture;
                        picture = null;
                    }
                }
                if (jpeg != null) {
                    HttpsURLConnection c = server.put("/live/" + server.name + "/" + camera, jpeg.length);
                    try (OutputStream out = c.getOutputStream()) { out.write(jpeg); }
                    next = Server.answer(c);
                } else {
                    next = Server.answer(server.open("/device/" + server.name + "/wait" + (camera.isEmpty() ? "" : "?now")));
                }
                if (!next.equals(camera)) wanted.accept(camera = next);
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                Log.w("HomeCamera", "live: " + e);
                if (!camera.isEmpty()) wanted.accept(camera = "");
                try { Thread.sleep(10_000); } catch (InterruptedException stop) { return; }
            }
        }
    }
}
