package com.hometablets.cameras;

import android.annotation.SuppressLint;
import android.content.Context;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.MediaRecorder;
import android.os.Handler;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.WindowManager;

import java.io.File;
import java.util.Arrays;
import java.util.Collections;

/**
 * One camera, recording into clips of about a minute with no gap between them. A finished clip
 * moves to the "ready" folder, where the Uploader finds it. No sound is recorded.
 * Everything here runs on the service's camera thread.
 */
class Cam {
    private static final String TAG = "HomeCamera";
    private static final int BITS_PER_SECOND = 1_000_000;
    private static final long CLIP_BYTES = BITS_PER_SECOND / 8 * 60; // a minute; longer when little moves
    private static final long STALL_MS = 60_000;

    interface Failed { void failed(Cam cam, boolean tooManyCameras); }

    final String name; // "front" or "back"
    long openedAt;
    private final Context context;
    private final Handler handler;
    private final Failed failed;
    private final File working, ready;

    private CameraDevice device;
    private MediaRecorder recorder;
    private boolean busy, recording;
    private File file, nextFile;
    private long clipStart, lastSize, lastGrowth;
    private int attempt; // callbacks of an earlier attempt are ignored

    Cam(Context context, String name, File working, File ready, Handler handler, Failed failed) {
        this.context = context;
        this.name = name;
        this.working = working;
        this.ready = ready;
        this.handler = handler;
        this.failed = failed;
    }

    boolean isOpen() { return busy; }
    boolean isRecording() { return recording; }

    @SuppressLint("MissingPermission") // (the service checks it first)
    void open() {
        if (busy) return;
        busy = true;
        openedAt = System.currentTimeMillis();
        final int mine = ++attempt;
        try {
            CameraManager cm = context.getSystemService(CameraManager.class);
            String id = find(cm);
            if (id == null) { fail("no such camera", false); return; }
            CameraCharacteristics about = cm.getCameraCharacteristics(id);
            cm.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    if (mine != attempt) { d.close(); return; }
                    device = d;
                    try { record(about, mine); } catch (Exception e) { fail("could not record: " + e, false); }
                }
                @Override public void onDisconnected(CameraDevice d) {
                    d.close();
                    if (mine == attempt) fail("taken by another app or camera", false);
                }
                @Override public void onError(CameraDevice d, int error) {
                    d.close();
                    if (mine == attempt) fail("camera error " + error, error == ERROR_MAX_CAMERAS_IN_USE);
                }
            }, handler);
        } catch (CameraAccessException e) {
            fail("could not open: " + e, e.getReason() == CameraAccessException.MAX_CAMERAS_IN_USE);
        } catch (Exception e) {
            fail("could not open: " + e, false);
        }
    }

    private String find(CameraManager cm) throws CameraAccessException {
        int want = name.equals("front") ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK;
        for (String id : cm.getCameraIdList()) {
            Integer facing = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
            if (facing != null && facing == want) return id;
        }
        return null;
    }

    private void record(CameraCharacteristics about, int mine) throws Exception {
        Size[] sizes = about.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP).getOutputSizes(MediaRecorder.class);
        Size size = new Size(1280, 720);
        if (!Arrays.asList(sizes).contains(size)) size = new Size(640, 480);
        Range<Integer> rate = slowRate(about.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES));

        MediaRecorder r = recorder = new MediaRecorder();
        r.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        r.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        r.setVideoSize(size.getWidth(), size.getHeight());
        r.setVideoFrameRate(rate.getUpper());
        r.setVideoEncodingBitRate(BITS_PER_SECOND);
        r.setOrientationHint(turn(about));
        r.setMaxFileSize(CLIP_BYTES);
        file = newFile();
        r.setOutputFile(file);
        r.setOnInfoListener((x, what, extra) -> { if (mine == attempt) nextClip(what); });
        r.setOnErrorListener((x, what, extra) -> { if (mine == attempt) fail("recorder error " + what, false); });
        r.prepare();

        Surface surface = r.getSurface();
        device.createCaptureSession(Collections.singletonList(surface), new CameraCaptureSession.StateCallback() {
            @Override public void onConfigured(CameraCaptureSession session) {
                if (mine != attempt) return;
                try {
                    CaptureRequest.Builder b = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
                    b.addTarget(surface);
                    b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, rate);
                    session.setRepeatingRequest(b.build(), null, handler);
                    r.start();
                    clipStart = lastGrowth = System.currentTimeMillis();
                    lastSize = 0;
                    recording = true;
                    Log.i(TAG, name + ": recording");
                } catch (Exception e) {
                    fail("could not start: " + e, false);
                }
            }
            @Override public void onConfigureFailed(CameraCaptureSession session) {
                if (mine == attempt) fail("camera refused the settings", false);
            }
        }, handler);
    }

    /** 15 pictures a second, or the slowest the camera offers above that: less heat, less data. */
    private static Range<Integer> slowRate(Range<Integer>[] all) {
        Range<Integer> best = null;
        for (Range<Integer> r : all) {
            if (r.getUpper() < 15) continue;
            if (best == null || r.getUpper() < best.getUpper()
                    || (r.getUpper().equals(best.getUpper()) && r.getLower() < best.getLower())) best = r;
        }
        return best != null ? best : all[0];
    }

    /** How far players must turn the picture for the way the tablet stands when recording starts. */
    @SuppressWarnings("deprecation")
    private int turn(CameraCharacteristics about) {
        int[] degrees = { 0, 90, 180, 270 };
        int screen = degrees[context.getSystemService(WindowManager.class).getDefaultDisplay().getRotation()];
        int sensor = about.get(CameraCharacteristics.SENSOR_ORIENTATION);
        return name.equals("front") ? (sensor + screen) % 360 : (sensor - screen + 360) % 360;
    }

    private File newFile() { return new File(working, name + "-" + System.nanoTime() + ".mp4"); }

    // The recorder moves to the next file by itself; it only has to be told which in time.
    private void nextClip(int what) {
        if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_FILESIZE_APPROACHING) {
            try {
                nextFile = newFile();
                recorder.setNextOutputFile(nextFile);
            } catch (Exception e) {
                fail("no next clip: " + e, false);
            }
        } else if (what == MediaRecorder.MEDIA_RECORDER_INFO_NEXT_OUTPUT_FILE_STARTED) {
            finish(file);
            file = nextFile;
            nextFile = null;
            clipStart = lastGrowth = System.currentTimeMillis();
            lastSize = 0;
        } else if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_FILESIZE_REACHED) {
            fail("clip ended without a next one", false);
        }
    }

    private void finish(File f) {
        if (!f.renameTo(new File(ready, name + "_" + clipStart + ".mp4"))) Log.w(TAG, name + ": clip not kept");
    }

    /** Called now and then: a camera that says it records but writes nothing is started again. */
    void check() {
        if (!busy) { open(); return; }
        long now = System.currentTimeMillis();
        long size = file == null ? 0 : file.length();
        if (recording && size != lastSize) { lastSize = size; lastGrowth = now; }
        if (now - (recording ? lastGrowth : openedAt) > STALL_MS) fail("nothing recorded for a minute", false);
    }

    private void fail(String why, boolean tooManyCameras) {
        Log.w(TAG, name + ": " + why);
        close();
        failed.failed(this, tooManyCameras);
    }

    void close() {
        attempt++;
        boolean was = recording;
        busy = recording = false;
        if (recorder != null) {
            try {
                if (was) { recorder.stop(); finish(file); }
            } catch (RuntimeException e) {
                Log.w(TAG, name + ": last clip lost"); // (stopped before a single picture)
            }
            recorder.release();
            recorder = null;
        }
        if (device != null) { device.close(); device = null; }
        if (file != null) file.delete(); // (already moved if it was good)
        if (nextFile != null) nextFile.delete();
        file = nextFile = null;
    }
}
