package com.hometablets.launcher.cameras;

import android.util.Log;

import java.io.OutputStream;
import java.util.ArrayDeque;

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
    // Live sound: Cam feeds in decimated PCM; the sound thread PUTs it while a viewer is listening.
    private final ArrayDeque<byte[]> sound = new ArrayDeque<>();
    private volatile String audioCamera = ""; // the camera a viewer is listening to, or "" for none

    Link(Server server, Orders told) {
        super("camera link");
        this.server = server;
        this.told = told;
    }

    /** The newest picture; one that wasn't sent yet is dropped, so live never falls behind. */
    synchronized void offer(String camera, byte[] jpeg) { from = camera; picture = jpeg; notifyAll(); }

    /** Whether a viewer is listening, so Cam only bothers to hand over sound when it will be sent. */
    boolean wantsAudio() { return !audioCamera.isEmpty(); }

    /** Decimated live PCM from Cam (mic thread); queued for the sound thread to send. */
    void offerAudio(byte[] pcm, int len) {
        // 44100 -> 11025: keep every 4th 16-bit sample (plenty for voice, a quarter of the data).
        int out = ((len / 2) + 3) / 4 * 2;
        byte[] d = new byte[out];
        for (int i = 0, j = 0; i + 1 < len && j + 1 < out; i += 8, j += 2) { d[j] = pcm[i]; d[j + 1] = pcm[i + 1]; }
        synchronized (sound) {
            if (audioCamera.isEmpty()) return;
            int have = 0;
            for (byte[] b : sound) have += b.length;
            if (have > 44_100) sound.pollFirst(); // ~2 s at 11025 Hz: drop the oldest, stay current
            sound.addLast(d);
            sound.notifyAll();
        }
    }

    @Override
    public void run() {
        Thread pump = new Thread(this::pushSound, "camera sound");
        pump.start();
        try {
            loop();
        } finally {
            pump.interrupt();
        }
    }

    private void loop() {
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
                String audio = "0";
                if (parts.length >= 4) { which = parts[0]; watch = parts[1]; quality = parts[2]; audio = parts[3]; }
                else if (parts.length == 3) { which = parts[0]; watch = parts[1]; quality = parts[2]; }
                else if (parts.length == 2) { which = parts[0]; watch = parts[1]; quality = "low"; }
                else { which = "off"; watch = ""; quality = "low"; } // "pending" or anything odd
                setAudioCamera("1".equals(audio) && !watch.isEmpty() ? watch : "");
                have = next;
                told.got(which, watch, quality);
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                Log.w("HomeCamera", "link: " + e);
                // No server: nobody is watching or listening, but the camera keeps doing what it did.
                setAudioCamera("");
                if (!watch.isEmpty()) { watch = ""; told.got(which, watch, quality); }
                have = "";
                try { Thread.sleep(10_000); } catch (InterruptedException stop) { return; }
            }
        }
    }

    private void setAudioCamera(String camera) {
        audioCamera = camera;
        synchronized (sound) { if (camera.isEmpty()) sound.clear(); sound.notifyAll(); }
    }

    /** Sends live sound in short batches while a viewer is listening; silent otherwise. */
    private void pushSound() {
        while (!Thread.currentThread().isInterrupted()) {
            String cam = audioCamera;
            if (cam.isEmpty()) {
                synchronized (sound) { try { sound.wait(500); } catch (InterruptedException e) { return; } }
                continue;
            }
            try {
                byte[] batch = nextSound(cam);
                if (batch == null) continue; // the viewer stopped listening, or the camera changed
                HttpsURLConnection c = server.put("/live-audio/" + cam, batch.length);
                try (OutputStream out = c.getOutputStream()) { out.write(batch); }
                Server.answer(c);
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                try { Thread.sleep(1_000); } catch (InterruptedException stop) { return; }
            }
        }
    }

    /** Waits briefly for sound and returns it as one batch, or null if listening stopped. */
    private byte[] nextSound(String cam) throws InterruptedException {
        synchronized (sound) {
            long until = System.currentTimeMillis() + 200;
            while (cam.equals(audioCamera) && sound.isEmpty()) {
                long left = until - System.currentTimeMillis();
                if (left <= 0) return null;
                sound.wait(left);
            }
            if (!cam.equals(audioCamera) || sound.isEmpty()) return null;
            int total = 0;
            for (byte[] b : sound) total += b.length;
            byte[] out = new byte[total];
            int at = 0;
            for (byte[] b : sound) { System.arraycopy(b, 0, out, at, b.length); at += b.length; }
            sound.clear();
            return out;
        }
    }
}
