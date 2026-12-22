package com.hometablets.launcher.cameras;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.YuvImage;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Handler;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.WindowManager;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.ByteBuffer;
import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * One camera. While it is open, the last seconds of video are kept in memory; when something
 * moves they go into a clip together with the minute that follows. A finished clip moves to
 * the "ready" folder, where the Uploader finds it. No sound is recorded.
 * Everything here runs on the camera thread (see Cameras).
 */
class Cam {
    private static final String TAG = "HomeCamera";
    private static final int BITS_PER_SECOND = 1_500_000;
    private static final long BEFORE_US = 5_000_000;             // kept from before the movement
    private static final long CLIP_US = 60_000_000;              // a clip's length...
    private static final long QUIET_US = 10_000_000;             // ...or longer: until this long after the last movement
    private static final long LONGEST_US = 5 * 60_000_000L;      // then a new clip follows
    private static final long LOOK_MS = 400, LIVE_MS = 200, STALL_MS = 60_000;

    private static class Frame {
        final byte[] data; final long time; final boolean key;
        Frame(byte[] data, long time, boolean key) { this.data = data; this.time = time; this.key = key; }
    }

    final String name; // "front" or "back"
    boolean record;    // save clips when something moves
    String quality = "low"; // live-picture resolution: low / medium / high (set before open())
    Link live;         // not null: somebody is watching this camera
    private final Context context;
    private final Handler handler;
    private final File working, ready;

    private CameraDevice device;
    private MediaCodec encoder;
    private Surface encoderInput;
    private ImageReader small;
    private boolean open;
    private int turn, attempt; // callbacks of an earlier attempt are ignored
    private long lastFrameAt, lastLook, lastLive;

    private Motion motion;
    private MediaFormat format;
    private final ArrayDeque<Frame> recent = new ArrayDeque<>();
    private MediaMuxer clip;
    private File clipFile;
    private int track;
    private long clipFrom, clipStartedMs, lastMoved;

    Cam(Context context, String name, File working, File ready, Handler handler) {
        this.context = context;
        this.name = name;
        this.working = working;
        this.ready = ready;
        this.handler = handler;
    }

    @SuppressLint("MissingPermission") // (Cameras checks it first)
    void open() {
        if (open) return;
        open = true;
        lastFrameAt = System.currentTimeMillis();
        final int mine = ++attempt;
        try {
            CameraManager cm = context.getSystemService(CameraManager.class);
            String id = find(cm);
            if (id == null) { fail("no such camera"); return; }
            CameraCharacteristics about = cm.getCameraCharacteristics(id);
            cm.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    if (mine != attempt) { d.close(); return; }
                    device = d;
                    try { begin(about, mine); } catch (Exception e) { fail("could not start: " + e); }
                }
                @Override public void onDisconnected(CameraDevice d) {
                    d.close();
                    if (mine == attempt) fail("taken by another app or camera");
                }
                @Override public void onError(CameraDevice d, int error) {
                    d.close();
                    if (mine == attempt) fail("camera error " + error);
                }
            }, handler);
        } catch (Exception e) {
            fail("could not open: " + e);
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

    private static Size pick(Size[] offered, Size... liked) {
        for (Size s : liked) if (Arrays.asList(offered).contains(s)) return s;
        return new Size(640, 480); // (every camera has it)
    }

    /** Live-picture sizes to try, biggest first, for the chosen resolution. */
    private static Size[] liveSizes(String quality) {
        switch (quality) {
            case "high":   return new Size[]{ new Size(1280, 720), new Size(1280, 960), new Size(1024, 768), new Size(960, 540), new Size(640, 480), new Size(640, 360) };
            case "medium": return new Size[]{ new Size(960, 540), new Size(800, 600), new Size(1024, 576), new Size(640, 480), new Size(640, 360) };
            default:       return new Size[]{ new Size(640, 360), new Size(640, 480) };
        }
    }

    private void begin(CameraCharacteristics about, int mine) throws Exception {
        StreamConfigurationMap sizes = about.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size size = pick(sizes.getOutputSizes(MediaCodec.class), new Size(1280, 720));
        // The live picture (what you watch and zoom on the page). Bigger = sharper, but more
        // battery, heat and data; "low" is the quiet default. Clips stay at the size above.
        Size look = pick(sizes.getOutputSizes(ImageFormat.YUV_420_888), liveSizes(quality));
        Range<Integer> rate = slowRate(about.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES));
        turn = turn(about);
        motion = new Motion();

        MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, size.getWidth(), size.getHeight());
        f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        f.setInteger(MediaFormat.KEY_BIT_RATE, BITS_PER_SECOND);
        f.setInteger(MediaFormat.KEY_FRAME_RATE, rate.getUpper());
        f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1); // a clip can begin only at one of these
        encoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);
        encoder.setCallback(new MediaCodec.Callback() {
            @Override public void onInputBufferAvailable(MediaCodec c, int index) { }
            @Override public void onOutputFormatChanged(MediaCodec c, MediaFormat now) { if (mine == attempt) format = now; }
            @Override public void onOutputBufferAvailable(MediaCodec c, int index, MediaCodec.BufferInfo info) {
                if (mine != attempt) return;
                byte[] data = new byte[info.size];
                ByteBuffer buf = c.getOutputBuffer(index);
                buf.position(info.offset);
                buf.get(data);
                c.releaseOutputBuffer(index, false);
                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) return; // (it is in the format too)
                try {
                    frame(new Frame(data, info.presentationTimeUs, (info.flags & MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0));
                } catch (Exception e) {
                    fail("could not save: " + e);
                }
            }
            @Override public void onError(MediaCodec c, MediaCodec.CodecException e) { if (mine == attempt) fail("encoder: " + e); }
        }, handler);
        encoder.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        encoderInput = encoder.createInputSurface();
        encoder.start();

        small = ImageReader.newInstance(look.getWidth(), look.getHeight(), ImageFormat.YUV_420_888, 2);
        small.setOnImageAvailableListener(r -> {
            if (mine != attempt) return;
            try (Image image = r.acquireLatestImage()) { if (image != null) look(image); }
            catch (IllegalStateException e) { Log.w(TAG, name + ": picture skipped: " + e); }
        }, handler);

        device.createCaptureSession(Arrays.asList(encoderInput, small.getSurface()), new CameraCaptureSession.StateCallback() {
            @Override public void onConfigured(CameraCaptureSession session) {
                if (mine != attempt) return;
                try {
                    CaptureRequest.Builder b = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
                    b.addTarget(encoderInput);
                    b.addTarget(small.getSurface());
                    b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, rate);
                    session.setRepeatingRequest(b.build(), null, handler);
                    Log.i(TAG, name + ": on");
                } catch (Exception e) {
                    fail("could not start: " + e);
                }
            }
            @Override public void onConfigureFailed(CameraCaptureSession session) {
                if (mine == attempt) fail("camera refused the settings");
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

    /** How far the picture must be turned for the way the tablet stands when the camera opens. */
    @SuppressWarnings("deprecation")
    private int turn(CameraCharacteristics about) {
        int[] degrees = { 0, 90, 180, 270 };
        int screen = degrees[context.getSystemService(WindowManager.class).getDefaultDisplay().getRotation()];
        int sensor = about.get(CameraCharacteristics.SENSOR_ORIENTATION);
        return name.equals("front") ? (sensor + screen) % 360 : (sensor - screen + 360) % 360;
    }

    // ---- video: the last seconds in memory, and the clip being written ----

    private void frame(Frame f) throws Exception {
        lastFrameAt = System.currentTimeMillis();
        recent.add(f);
        dropOld();
        if (clip == null) return;
        write(f);
        long length = f.time - clipFrom;
        boolean quiet = f.time - lastMoved > QUIET_US;
        if ((length > CLIP_US && quiet) || length > LONGEST_US) endClip();
    }

    /** Drops whole groups (a key frame and what builds on it) while the rest still reaches back far enough. */
    private void dropOld() {
        long newest = recent.getLast().time;
        while (true) {
            int count = 0;
            long nextKey = -1;
            for (Frame f : recent) {
                if (count > 0 && f.key) { nextKey = f.time; break; }
                count++;
            }
            if (nextKey < 0 || newest - nextKey < BEFORE_US) return;
            for (int i = 0; i < count; i++) recent.remove();
        }
    }

    private void startClip() throws Exception {
        while (!recent.isEmpty() && !recent.getFirst().key) recent.remove();
        if (format == null || recent.isEmpty()) return;
        clipFile = new File(working, name + "-" + System.nanoTime() + ".mp4");
        clip = new MediaMuxer(clipFile.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        clip.setOrientationHint(turn);
        track = clip.addTrack(format);
        clip.start();
        clipFrom = recent.getFirst().time;
        clipStartedMs = System.currentTimeMillis() - (recent.getLast().time - clipFrom) / 1000;
        for (Frame f : recent) write(f);
        Log.i(TAG, name + ": something moved, saving");
    }

    private void write(Frame f) {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        info.set(0, f.data.length, f.time - clipFrom, f.key ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
        clip.writeSampleData(track, ByteBuffer.wrap(f.data), info);
    }

    private void endClip() {
        if (clip == null) return;
        MediaMuxer done = clip;
        clip = null;
        try {
            done.stop();
            if (!clipFile.renameTo(new File(ready, name + "_" + clipStartedMs + ".mp4"))) Log.w(TAG, name + ": clip not kept");
        } catch (RuntimeException e) {
            Log.w(TAG, name + ": clip lost: " + e);
        }
        done.release();
        clipFile.delete(); // (already moved if it was good)
    }

    // ---- small pictures: has something moved, and live view ----

    private void look(Image image) {
        long now = System.currentTimeMillis();
        if (record && now - lastLook >= LOOK_MS) {
            lastLook = now;
            if (motion.moved(squares(image)) && !recent.isEmpty()) {
                lastMoved = recent.getLast().time;
                if (clip == null) try { startClip(); } catch (Exception e) { fail("no clip: " + e); return; }
            }
        }
        if (live != null && now - lastLive >= LIVE_MS) {
            lastLive = now;
            live.offer(name, jpeg(image));
        }
    }

    private static float[] squares(Image image) {
        Image.Plane plane = image.getPlanes()[0]; // brightness only
        ByteBuffer buf = plane.getBuffer();
        int row = plane.getRowStride(), w = image.getWidth(), h = image.getHeight();
        float[] sum = new float[Motion.SQUARES];
        int[] count = new int[Motion.SQUARES];
        for (int y = 0; y < h; y += 4) {
            for (int x = 0; x < w; x += 4) {
                int i = y * Motion.DOWN / h * Motion.ACROSS + x * Motion.ACROSS / w;
                sum[i] += buf.get(y * row + x) & 255;
                count[i]++;
            }
        }
        for (int i = 0; i < sum.length; i++) sum[i] /= count[i];
        return sum;
    }

    private byte[] jpeg(Image image) {
        int w = image.getWidth(), h = image.getHeight();
        byte[] nv21 = new byte[w * h * 3 / 2];
        Image.Plane[] p = image.getPlanes();
        ByteBuffer y = p[0].getBuffer(), u = p[1].getBuffer(), v = p[2].getBuffer();
        for (int r = 0; r < h; r++) { y.position(r * p[0].getRowStride()); y.get(nv21, r * w, w); }
        int at = w * h;
        for (int r = 0; r < h / 2; r++) {
            for (int c = 0; c < w / 2; c++) {
                nv21[at++] = v.get(r * p[2].getRowStride() + c * p[2].getPixelStride());
                nv21[at++] = u.get(r * p[1].getRowStride() + c * p[1].getPixelStride());
            }
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream(60_000);
        new YuvImage(nv21, ImageFormat.NV21, w, h, null).compressToJpeg(new Rect(0, 0, w, h), 70, out);
        if (turn == 0) return out.toByteArray();
        Bitmap b = BitmapFactory.decodeByteArray(out.toByteArray(), 0, out.size());
        Matrix m = new Matrix();
        m.postRotate(turn);
        out.reset();
        Bitmap.createBitmap(b, 0, 0, w, h, m, false).compress(Bitmap.CompressFormat.JPEG, 70, out);
        return out.toByteArray();
    }

    // ---- ending ----

    /** Called now and then: a camera that is open but gives nothing is closed, to be opened again. */
    void check() {
        if (open && System.currentTimeMillis() - lastFrameAt > STALL_MS) fail("no picture for a minute");
    }

    /** (Cameras opens it again at its next check.) */
    private void fail(String why) {
        Log.w(TAG, name + ": " + why);
        close();
    }

    void close() {
        if (!open) return;
        attempt++;
        open = false;
        endClip();
        if (device != null) { device.close(); device = null; }
        if (encoder != null) { encoder.release(); encoder = null; }
        if (encoderInput != null) { encoderInput.release(); encoderInput = null; }
        if (small != null) { small.close(); small = null; }
        recent.clear();
        format = null;
    }
}
