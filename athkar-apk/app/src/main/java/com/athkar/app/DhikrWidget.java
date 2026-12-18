package com.athkar.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** ويدجت الشاشة الرئيسية: ذكر اليوم والسلسلة. */
public class DhikrWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) {
            try { m.updateAppWidget(id, build(c)); } catch (Exception ignored) { }
        }
    }

    static RemoteViews build(Context c) {
        SharedPreferences p = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_dhikr);
        v.setTextViewText(R.id.w_text, p.getString("text", "افتح التطبيق لعرض ذكر اليوم"));
        v.setTextViewText(R.id.w_ref, p.getString("ref", ""));
        v.setTextViewText(R.id.w_streak, p.getString("streak", ""));
        PendingIntent open = PendingIntent.getActivity(c, 21, new Intent(c, MainActivity.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, open);
        return v;
    }

    static void save(Context c, String text, String ref, String streak) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit()
                .putString("text", text).putString("ref", ref).putString("streak", streak).apply();
        refresh(c);
    }

    static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, DhikrWidget.class));
            for (int id : ids) m.updateAppWidget(id, build(c));
        } catch (Exception ignored) { }
    }
}
