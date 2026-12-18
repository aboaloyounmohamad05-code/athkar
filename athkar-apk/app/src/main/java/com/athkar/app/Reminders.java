package com.athkar.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Calendar;

/** إدارة تنبيهات أذكار الصباح والمساء. */
public class Reminders {

    public static final String CHANNEL = "athkar_reminders";
    public static final String ACTION = "com.athkar.app.REMIND";
    static final String[] IDS = {"morning", "evening"};

    static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }

    static int defH(String id) { return "morning".equals(id) ? 6 : 17; }
    static int defM(String id) { return "morning".equals(id) ? 0 : 30; }

    static String today() {
        Calendar k = Calendar.getInstance();
        return String.format(java.util.Locale.US, "%04d-%02d-%02d",
                k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH));
    }

    static void markDone(Context c, String id, String date) {
        if (!"morning".equals(id) && !"evening".equals(id)) return;
        sp(c).edit().putString(id + "_done", date == null ? "" : date).apply();
    }

    static boolean doneToday(Context c, String id) {
        return today().equals(sp(c).getString(id + "_done", ""));
    }

    static boolean isOn(Context c, String id) {
        return sp(c).getBoolean(id + "_on", false);
    }

    static void set(Context c, String id, boolean on, int h, int m) {
        h = Math.max(0, Math.min(23, h));
        m = Math.max(0, Math.min(59, m));
        sp(c).edit()
                .putBoolean(id + "_on", on)
                .putInt(id + "_h", h)
                .putInt(id + "_m", m)
                .apply();
        if (on) schedule(c, id); else cancel(c, id);
    }

    static String toJson(Context c) {
        SharedPreferences p = sp(c);
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < IDS.length; i++) {
            String id = IDS[i];
            if (i > 0) sb.append(',');
            sb.append('"').append(id).append("\":{\"on\":")
                    .append(p.getBoolean(id + "_on", false))
                    .append(",\"h\":").append(p.getInt(id + "_h", defH(id)))
                    .append(",\"m\":").append(p.getInt(id + "_m", defM(id)))
                    .append('}');
        }
        return sb.append('}').toString();
    }

    static PendingIntent pending(Context c, String id) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction(ACTION);
        i.putExtra("id", id);
        int req = "morning".equals(id) ? 1 : 2;
        return PendingIntent.getBroadcast(c, req, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** يجدول أقرب موعد قادم (اليوم أو غدًا) لهذا التنبيه. */
    static void schedule(Context c, String id) {
        SharedPreferences p = sp(c);
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, p.getInt(id + "_h", defH(id)));
        cal.set(Calendar.MINUTE, p.getInt(id + "_m", defM(id)));
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 1000) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        long when = cal.getTimeInMillis();
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            PendingIntent pi = pending(c, id);
            if (canExact(c)) {
                try {
                    Intent showI = new Intent(c, MainActivity.class);
                    PendingIntent show = PendingIntent.getActivity(c, 3, showI,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(when, show), pi);
                    return;
                } catch (SecurityException ignored) {
                    // لا إذن للتنبيه الدقيق: نستخدم الجدولة التقريبية أدناه
                }
            }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
        } catch (Exception ignored) {
            // لا نترك أي خطأ في الجدولة يُسقط التطبيق
        }
    }

    /** هل يسمح النظام بالتنبيهات الدقيقة؟ (أندرويد ١٢+ يتطلب إذنًا خاصًا) */
    static boolean canExact(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
                return am != null && am.canScheduleExactAlarms();
            }
        } catch (Exception ignored) { }
        return true;
    }

    static void cancel(Context c, String id) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(pending(c, id));
        } catch (Exception ignored) { }
    }

    static void rescheduleAll(Context c) {
        for (String id : IDS) {
            try {
                if (isOn(c, id)) schedule(c, id);
            } catch (Exception ignored) { }
        }
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL, c.getString(R.string.channel_name), NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
        }
    }
}
