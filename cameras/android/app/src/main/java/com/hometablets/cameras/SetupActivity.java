package com.hometablets.cameras;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

/** The app's only screen: where to send the video, which cameras, start and stop. */
public class SetupActivity extends Activity {
    private final Handler handler = new Handler();
    private EditText name, server, key, fingerprint;
    private RadioGroup which;
    private Button button;
    private TextView status;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        SharedPreferences prefs = RecorderService.prefs(this);
        // From cameras/setup-camera.ps1. Only on a tablet not set up yet, so that no other
        // app can point the cameras somewhere else.
        Intent in = getIntent();
        if (!prefs.contains("server") && in.hasExtra("server")) {
            SharedPreferences.Editor e = prefs.edit();
            for (String k : new String[] { "name", "server", "key", "fingerprint", "which" }) if (in.hasExtra(k)) e.putString(k, in.getStringExtra(k));
            e.apply();
        }

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(48, 48, 48, 32);
        name = field(box, "Name of this tablet (letters, numbers, - and _)", prefs.getString("name", ""));
        server = field(box, "Server, e.g. https://203.0.113.5", prefs.getString("server", ""));
        key = field(box, "Upload key", prefs.getString("key", ""));
        fingerprint = field(box, "Server certificate fingerprint", prefs.getString("fingerprint", ""));
        which = new RadioGroup(this);
        for (String w : new String[] { "both", "front", "back" }) {
            RadioButton b = new RadioButton(this);
            b.setId(View.generateViewId());
            b.setText(w);
            b.setTag(w);
            which.addView(b);
            if (w.equals(prefs.getString("which", "both"))) which.check(b.getId());
        }
        box.addView(which);
        button = new Button(this);
        button.setOnClickListener(v -> toggle());
        box.addView(button);
        status = new TextView(this);
        status.setTextSize(16);
        box.addView(status);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
    }

    private EditText field(LinearLayout box, String label, String value) {
        TextView t = new TextView(this);
        t.setText(label);
        box.addView(t);
        EditText e = new EditText(this);
        e.setSingleLine();
        e.setText(value);
        box.addView(e);
        return e;
    }

    private void toggle() {
        SharedPreferences prefs = RecorderService.prefs(this);
        Intent service = new Intent(this, RecorderService.class);
        if (prefs.getBoolean("on", false)) {
            prefs.edit().putBoolean("on", false).apply();
            stopService(service);
            return;
        }
        if (!RecorderService.allowed(this)) {
            if (!Settings.canDrawOverlays(this)) startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            else requestPermissions(new String[] { Manifest.permission.CAMERA }, 1);
            return;
        }
        prefs.edit()
                .putString("name", name.getText().toString().trim())
                .putString("server", server.getText().toString().trim().replaceAll("/+$", ""))
                .putString("key", key.getText().toString().trim())
                .putString("fingerprint", fingerprint.getText().toString().trim())
                .putString("which", (String) findViewById(which.getCheckedRadioButtonId()).getTag())
                .putBoolean("on", true).apply();
        startForegroundService(service);
    }

    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            button.setText(RecorderService.prefs(SetupActivity.this).getBoolean("on", false) ? "Turn the camera off" : "Turn the camera on");
            status.setText(RecorderService.status());
            handler.postDelayed(this, 1000);
        }
    };
    @Override protected void onResume() { super.onResume(); refresh.run(); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(refresh); }
}
