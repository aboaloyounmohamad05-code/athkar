package com.athkar.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class ReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent intent) {
        CrashLog.install(c);
        try {
            String id = intent.getStringExtra("id");
            if (id == null || !Reminders.isOn(c, id)) return;
            // نجدول موعد الغد أولًا حتى لا ينقطع التنبيه لو فشل العرض
            Reminders.schedule(c, id);
            // لا ننبّه من أتمّ هذا القسم اليوم
            if (Reminders.doneToday(c, id)) return;
            show(c, id);
        } catch (Exception ignored) { }
    }

    static void show(Context c, String id) {
        Reminders.ensureChannel(c);
        boolean morning = "morning".equals(id);

        Intent open = new Intent(c, MainActivity.class);
        open.putExtra("open", id);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, morning ? 11 : 12, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, Reminders.CHANNEL)
                : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(c.getString(morning ? R.string.notif_title_morning : R.string.notif_title_evening))
                .setContentText(c.getString(morning ? R.string.notif_text_morning : R.string.notif_text_evening))
                .setContentIntent(tap)
                .setAutoCancel(true);

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try {
                nm.notify(morning ? 101 : 102, b.build());
            } catch (SecurityException ignored) {
                // لم يُمنح إذن الإشعارات
            }
        }
    }
}
