package com.athkar.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Looper;
import android.os.SystemClock;

public class MainActivity extends Activity {

    private WebView web;
    private boolean pageReady = false;
    private String pendingOpen = null;

    /** الجسر الذي تستخدمه الصفحة لضبط التنبيهات. */
    private class Bridge {
        @JavascriptInterface
        public String readBundledAsset(String name) {
            if (name == null || !name.matches("(?:data/(quran-uthmani|bukhari-meta|muslim-meta|bukhari-[0-9]{2}|muslim-[0-9]{2})\\.json|qcf4/pages/[0-9]{3}\\.json)")) return "";
            try (java.io.InputStream in = getAssets().open(name);
                 java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                return new String(out.toByteArray(), java.nio.charset.StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String readBundledAssetChunk(String name, int offset, int maxBytes) {
            if (name == null || !name.matches("(?:data/(quran-uthmani|bukhari-meta|muslim-meta|bukhari-[0-9]{2}|muslim-[0-9]{2})\\.json|qcf4/pages/[0-9]{3}\\.json)")) return "";
            if (offset < 0 || maxBytes < 1) return "";
            int safeLength = Math.min(maxBytes, 192 * 1024);
            try (java.io.InputStream in = getAssets().open(name)) {
                long remaining = offset;
                while (remaining > 0) {
                    long skipped = in.skip(remaining);
                    if (skipped <= 0) {
                        if (in.read() == -1) return "";
                        skipped = 1;
                    }
                    remaining -= skipped;
                }
                byte[] buffer = new byte[safeLength];
                int count = in.read(buffer);
                if (count <= 0) return "";
                byte[] chunk = count == buffer.length ? buffer : java.util.Arrays.copyOf(buffer, count);
                return android.util.Base64.encodeToString(chunk, android.util.Base64.NO_WRAP);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void markDone(String id, String date) {
            Reminders.markDone(MainActivity.this, id, date);
        }

        @JavascriptInterface
        public void setWidget(String text, String ref, String streak) {
            DhikrWidget.save(MainActivity.this, text == null ? "" : text, ref == null ? "" : ref, streak == null ? "" : streak);
        }

        @JavascriptInterface
        public boolean canShareImage() {
            return Build.VERSION.SDK_INT >= 29;
        }

        @JavascriptInterface
        public void shareImage(final String base64) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        byte[] bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                        android.content.ContentValues v = new android.content.ContentValues();
                        v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, "athkar_" + System.currentTimeMillis() + ".png");
                        v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png");
                        v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/Athkar");
                        android.net.Uri u = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                        if (u == null) return;
                        java.io.OutputStream os = getContentResolver().openOutputStream(u);
                        if (os == null) return;
                        os.write(bytes);
                        os.close();
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("image/png");
                        i.putExtra(Intent.EXTRA_STREAM, u);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(i, null));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void setAdhanEnabled(boolean enabled) {
            Prayers.setAdhanEnabled(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public void playAdhanTest() {
            try { AdhanService.start(MainActivity.this); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void stopAdhan() {
            try { AdhanService.stop(MainActivity.this); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void setPrayerAlarms(String json) {
            try { Prayers.setEvents(MainActivity.this, json); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void askNotifPermission() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askNotificationPermission();
                }
            });
        }

        @JavascriptInterface
        public void requestLocation() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    fetchLocation();
                }
            });
        }

        @JavascriptInterface
        public boolean hasCompass() {
            SensorManager m = (SensorManager) getSystemService(SENSOR_SERVICE);
            return m != null && m.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null;
        }

        @JavascriptInterface
        public void startCompass(final double lat, final double lng) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        decl = new GeomagneticField((float) lat, (float) lng, 0f, System.currentTimeMillis()).getDeclination();
                    } catch (Exception e) {
                        decl = 0f;
                    }
                    compassWanted = true;
                    registerCompass();
                }
            });
        }

        @JavascriptInterface
        public void stopCompass() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    compassWanted = false;
                    unregisterCompass();
                }
            });
        }

        @JavascriptInterface
        public boolean exactAllowed() {
            return Reminders.canExact(MainActivity.this);
        }

        @JavascriptInterface
        public void openExactSettings() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 31) {
                            Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                    android.net.Uri.parse("package:" + getPackageName()));
                            startActivity(i);
                        }
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public String getLastCrash() {
            return CrashLog.last(MainActivity.this);
        }

        @JavascriptInterface
        public void clearCrash() {
            CrashLog.clear(MainActivity.this);
        }

        @JavascriptInterface
        public String getReminders() {
            return Reminders.toJson(MainActivity.this);
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                android.os.Vibrator v = (android.os.Vibrator) getSystemService(android.content.Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                long d = Math.max(1, Math.min(200, ms));
                if (Build.VERSION.SDK_INT >= 26) {
                    v.vibrate(android.os.VibrationEffect.createOneShot(d, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(d);
                }
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, null));
                    } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public boolean notifEnabled() {
            android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
            return nm != null && nm.areNotificationsEnabled();
        }

        @JavascriptInterface
        public void testNotification() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askNotificationPermission();
                    ReminderReceiver.show(MainActivity.this, "morning");
                }
            });
        }

        @JavascriptInterface
        public void setReminder(final String id, final boolean on, final int h, final int m) {
            if (!"morning".equals(id) && !"evening".equals(id)) return;
            try {
                Reminders.ensureChannel(MainActivity.this);
                Reminders.set(MainActivity.this, id, on, h, m);
            } catch (Exception ignored) { }
            if (on) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        askNotificationPermission();
                    }
                });
            }
        }
    }

    // ---------- البوصلة ----------
    private boolean compassWanted = false;
    private boolean compassRegistered = false;
    private float decl = 0f;
    private long lastSend = 0;
    private final float[] rotM = new float[9];
    private final float[] ori = new float[3];
    private final SensorEventListener compassListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent e) {
            long now = SystemClock.uptimeMillis();
            if (now - lastSend < 120 || web == null) return;
            lastSend = now;
            float[] v = e.values.length > 4 ? java.util.Arrays.copyOf(e.values, 4) : e.values;
            SensorManager.getRotationMatrixFromVector(rotM, v);
            SensorManager.getOrientation(rotM, ori);
            double az = Math.toDegrees(ori[0]) + decl;
            az = ((az % 360) + 360) % 360;
            web.evaluateJavascript("window.onHeading&&window.onHeading(" + Math.round(az) + ")", null);
        }

        @Override
        public void onAccuracyChanged(Sensor s, int a) { }
    };

    private void registerCompass() {
        if (compassRegistered) return;
        try {
            SensorManager m = (SensorManager) getSystemService(SENSOR_SERVICE);
            Sensor s = m == null ? null : m.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (s != null) {
                m.registerListener(compassListener, s, SensorManager.SENSOR_DELAY_UI);
                compassRegistered = true;
            }
        } catch (Exception ignored) { }
    }

    private void unregisterCompass() {
        if (!compassRegistered) return;
        try {
            SensorManager m = (SensorManager) getSystemService(SENSOR_SERVICE);
            if (m != null) m.unregisterListener(compassListener);
        } catch (Exception ignored) { }
        compassRegistered = false;
    }

    // ---------- الموقع ----------
    private void sendLocation(final Location l) {
        final String js = l == null
                ? "window.onLocation&&window.onLocation(null)"
                : "window.onLocation&&window.onLocation(" + l.getLatitude() + "," + l.getLongitude() + ")";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript(js, null);
            }
        });
    }

    private void fetchLocation() {
        try {
            if (Build.VERSION.SDK_INT >= 23
                    && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, 8);
                return;
            }
            final LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (lm == null) { sendLocation(null); return; }
            Location best = null;
            java.util.List<String> provs = lm.getProviders(true);
            for (String p : provs) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null) { sendLocation(best); return; }
            if (provs.isEmpty()) { sendLocation(null); return; }
            String prov = provs.contains(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : provs.get(0);
            lm.requestSingleUpdate(prov, new LocationListener() {
                @Override
                public void onLocationChanged(Location l) { sendLocation(l); }

                @Override
                public void onStatusChanged(String p, int s, Bundle b) { }

                @Override
                public void onProviderEnabled(String p) { }

                @Override
                public void onProviderDisabled(String p) { }
            }, Looper.getMainLooper());
        } catch (Exception e) {
            sendLocation(null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 8) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) fetchLocation();
            else sendLocation(null);
        }
    }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CrashLog.install(this);

        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#06180f"));
        w.setNavigationBarColor(Color.parseColor("#06180f"));
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#06180f"));
        web.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "AthkarApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                openPending();
            }
        });
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        pendingOpen = getIntent() != null ? getIntent().getStringExtra("open") : null;

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl("file:///android_asset/index.html");
        }

        try { Reminders.rescheduleAll(this); } catch (Exception ignored) { }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // قد يعود المستخدم من شاشة إذن التنبيه الدقيق، فنعيد الجدولة بالطريقة الأدق
        try { Reminders.rescheduleAll(this); } catch (Exception ignored) { }
        try { Prayers.scheduleNext(this); } catch (Exception ignored) { }
        if (compassWanted) registerCompass();
    }

    @Override
    protected void onPause() {
        unregisterCompass();
        super.onPause();
    }

    private void openPending() {
        if (pendingOpen != null && pageReady) {
            String m = pendingOpen;
            pendingOpen = null;
            if (m.matches("[a-z]{2,20}")) {
                web.evaluateJavascript("window.openFromApp&&window.openFromApp('" + m + "')", null);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        pendingOpen = intent.getStringExtra("open");
        openPending();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // يعود للقائمة الرئيسية من القارئ أو شاشة الإنهاء أو الإعدادات قبل إغلاق التطبيق
        web.evaluateJavascript(
            "(window.__back ? window.__back() : 'exit')",
            value -> {
                if (value == null || !value.contains("handled")) {
                    MainActivity.super.onBackPressed();
                }
            });
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
