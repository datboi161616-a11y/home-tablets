package com.hometablets.cameras;

import android.content.SharedPreferences;
import android.util.Log;

import java.io.File;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.util.Arrays;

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

    private boolean send(File clip) {
        HttpURLConnection c = null;
        try {
            String camera = clip.getName().substring(0, clip.getName().indexOf('_'));
            c = (HttpURLConnection) new URL(prefs.getString("server", "") + "/upload/" + prefs.getString("name", "") + "/" + camera + "/" + time(clip)).openConnection();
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
