package com.athkar.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class PrayerReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent intent) {
        CrashLog.install(c);
        try {
            String k = intent.getStringExtra("k");
            String p = intent.getStringExtra("p");
            long t = intent.getLongExtra("t", 0);
            Prayers.scheduleNext(c);
            if (k == null || p == null || System.currentTimeMillis() - t > 10 * 60 * 1000L) return;
            // تجاهل أي إنذار أذان قديم إذا عطّل المستخدم الخيار بعد جدولته.
            if ("adhan".equals(k) && !Prayers.isAdhanEnabled(c)) return;
            show(c, k, p);
            if ("adhan".equals(k)) {
                try { AdhanService.start(c); } catch (Exception ignored) { }
            }
        } catch (Exception ignored) { }
    }

    static void show(Context c, String k, String p) {
        Prayers.ensureChannel(c);
        boolean adhan = "adhan".equals(k);
        String name = Prayers.nameOf(p);

        Intent open = new Intent(c, MainActivity.class);
        open.putExtra("open", adhan ? "prayer" : "afterprayer");
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, adhan ? 31 : 32, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, Prayers.CHANNEL)
                : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(adhan ? "حان وقت صلاة " + name : "أذكار بعد صلاة " + name)
                .setContentText(adhan ? "حيَّ على الصلاة، حيَّ على الفلاح" : "لا تنسَ أذكار ما بعد الصلاة")
                .setContentIntent(tap)
                .setAutoCancel(true);

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try { nm.notify(adhan ? 201 : 202, b.build()); }
            catch (SecurityException ignored) { }
        }
    }
}
