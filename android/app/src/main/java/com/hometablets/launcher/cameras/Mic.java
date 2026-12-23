package com.hometablets.launcher.cameras;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaRecorder;
import android.os.Handler;
import android.util.Log;

import java.nio.ByteBuffer;

/**
 * Records microphone sound as AAC on its own thread and hands each encoded frame to Cam, which
 * muxes it alongside the video into the current piece. Best-effort: if the mic or the encoder
 * won't start, there is simply no sound and the video is untouched. Started and stopped with the
 * camera (Cam.open / Cam.close).
 */
final class Mic extends Thread {
    interface Sink {
        void audioFormat(MediaFormat format);                     // once, on the camera thread
        void audio(ByteBuffer data, MediaCodec.BufferInfo info);  // per frame, on the camera thread
        void pcm(byte[] data, int length);                        // raw PCM, on the mic thread; valid only during the call
    }

    private static final int RATE = 44_100, BITS = 64_000;

    private final Handler handler; // the camera thread; every Sink call is posted here
    private final Sink sink;
    private volatile boolean stop;

    Mic(Handler handler, Sink sink) {
        super("mic");
        this.handler = handler;
        this.sink = sink;
    }

    @Override
    public void run() {
        AudioRecord record = null;
        MediaCodec encoder = null;
        try {
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            record = new AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 4096) * 2);
            if (record.getState() != AudioRecord.STATE_INITIALIZED) { Log.w("HomeCamera", "mic: not available"); return; }

            MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1);
            f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            f.setInteger(MediaFormat.KEY_BIT_RATE, BITS);
            encoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
            encoder.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            encoder.start();
            record.startRecording();

            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            byte[] pcm = new byte[4096];
            long samples = 0;
            boolean toldFormat = false;
            while (!stop) {
                int n = record.read(pcm, 0, pcm.length);
                if (n <= 0) continue;
                sink.pcm(pcm, n); // for the live stream; recording continues below
                int in = encoder.dequeueInputBuffer(10_000);
                if (in >= 0) {
                    ByteBuffer ib = encoder.getInputBuffer(in);
                    ib.clear();
                    ib.put(pcm, 0, n);
                    encoder.queueInputBuffer(in, 0, n, samples * 1_000_000L / RATE, 0);
                    samples += n / 2; // 16-bit mono
                }
                for (;;) {
                    int out = encoder.dequeueOutputBuffer(info, 0);
                    if (out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        if (!toldFormat) { toldFormat = true; MediaFormat af = encoder.getOutputFormat(); handler.post(() -> sink.audioFormat(af)); }
                        continue;
                    }
                    if (out < 0) break;
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && info.size > 0) {
                        ByteBuffer ob = encoder.getOutputBuffer(out);
                        byte[] copy = new byte[info.size];
                        ob.position(info.offset);
                        ob.get(copy, 0, info.size);
                        MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
                        bi.set(0, copy.length, info.presentationTimeUs, info.flags);
                        handler.post(() -> sink.audio(ByteBuffer.wrap(copy), bi));
                    }
                    encoder.releaseOutputBuffer(out, false);
                }
            }
        } catch (Exception e) {
            Log.w("HomeCamera", "mic: " + e);
        } finally {
            try { if (record != null) { record.stop(); record.release(); } } catch (Exception ignore) { }
            try { if (encoder != null) { encoder.stop(); encoder.release(); } } catch (Exception ignore) { }
        }
    }

    void finish() { stop = true; }
}
