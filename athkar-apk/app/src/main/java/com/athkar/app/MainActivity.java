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
        public String getReminders() {
            return Reminders.toJson(MainActivity.this);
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
            Reminders.ensureChannel(MainActivity.this);
            Reminders.set(MainActivity.this, id, on, h, m);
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

        Reminders.rescheduleAll(this);
    }

    private void openPending() {
        if (pendingOpen != null && pageReady) {
            String m = pendingOpen;
            pendingOpen = null;
            if ("morning".equals(m) || "evening".equals(m)) {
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
            "(function(){var ids=['settings','reader','finish'];" +
            "for(var i=0;i<ids.length;i++){var e=document.getElementById(ids[i]);" +
            "if(e&&e.classList.contains('on')){document.getElementById(ids[i]==='settings'?'sback':'back').click();return 'handled';}}" +
            "return 'exit';})()",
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
