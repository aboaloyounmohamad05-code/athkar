package com.athkar.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** تنبيهات أوقات الصلاة وتذكير أذكار ما بعد الصلاة. تُحسب الأوقات في الصفحة وتُمرَّر إلى هنا. */
public class Prayers {

    public static final String CHANNEL = "athkar_prayers";
    public static final String ACTION = "com.athkar.app.PRAYER";

    static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("prayers", Context.MODE_PRIVATE);
    }

    static void setAdhanEnabled(Context c, boolean enabled) {
        sp(c).edit().putBoolean("adhan_enabled", enabled).apply();
        // إيقاف التشغيل فور تعطيل الخيار، حتى لو كان الأذان يعمل حالياً.
        if (!enabled) {
            try { AdhanService.stop(c); } catch (RuntimeException ignored) { }
        }
    }

    static boolean isAdhanEnabled(Context c) {
        return sp(c).getBoolean("adhan_enabled", false);
    }

    static void setEvents(Context c, String json) {
        sp(c).edit().putString("events", json == null ? "[]" : json).apply();
        scheduleNext(c);
    }

    static PendingIntent pi(Context c, String k, String p, long t) {
        Intent i = new Intent(c, PrayerReceiver.class);
        i.setAction(ACTION);
        i.putExtra("k", k);
        i.putExtra("p", p);
        i.putExtra("t", t);
        return PendingIntent.getBroadcast(c, 5, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** يجدول أقرب حدث قادم فقط؛ وعند وقوعه يجدول الذي يليه. */
    static void scheduleNext(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            JSONArray a = new JSONArray(sp(c).getString("events", "[]"));
            long now = System.currentTimeMillis();
            JSONObject best = null;
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                long t = o.optLong("t", 0);
                if (t > now + 500 && (best == null || t < best.optLong("t"))) best = o;
            }
            if (best == null) {
                am.cancel(pi(c, "", "", 0));
                return;
            }
            long when = best.optLong("t");
            PendingIntent p = pi(c, best.optString("k"), best.optString("p"), when);
            if (Reminders.canExact(c)) {
                try {
                    Intent showI = new Intent(c, MainActivity.class);
                    PendingIntent show = PendingIntent.getActivity(c, 4, showI,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(when, show), p);
                    return;
                } catch (SecurityException ignored) { }
            }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, p);
        } catch (Exception ignored) { }
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL, "أوقات الصلاة", NotificationManager.IMPORTANCE_HIGH);
                nm.createNotificationChannel(ch);
            }
        }
    }

    static String nameOf(String p) {
        if ("fajr".equals(p)) return "الفجر";
        if ("dhuhr".equals(p)) return "الظهر";
        if ("asr".equals(p)) return "العصر";
        if ("maghrib".equals(p)) return "المغرب";
        if ("isha".equals(p)) return "العشاء";
        return "الصلاة";
    }
}
