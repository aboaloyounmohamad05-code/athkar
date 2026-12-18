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

public class MainActivity extends Activity {

    private WebView web;
    private boolean pageReady = false;
    private String pendingOpen = null;

    /** الجسر الذي تستخدمه الصفحة لضبط التنبيهات. */
    private class Bridge {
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
    }

    private void openPending() {
        if (pendingOpen != null && pageReady) {
            String m = pendingOpen;
            pendingOpen = null;
            if (m.matches("[a-z]{2,20}")) {
                web.evaluateJavascript("start('" + m + "')", null);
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
