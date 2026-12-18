package com.athkar.app;

import android.content.Context;

import java.io.PrintWriter;
import java.io.StringWriter;

/** يحفظ آخر خطأ مفاجئ ليظهر في شاشة الإعدادات فيسهل تشخيصه. */
public class CrashLog {

    private static boolean installed = false;

    static synchronized void install(final Context ctx) {
        if (installed) return;
        installed = true;
        final Context app = ctx.getApplicationContext();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(Thread t, Throwable e) {
                try {
                    StringWriter sw = new StringWriter();
                    e.printStackTrace(new PrintWriter(sw));
                    String s = sw.toString();
                    if (s.length() > 3000) s = s.substring(0, 3000);
                    app.getSharedPreferences("crash", Context.MODE_PRIVATE).edit().putString("last", s).commit();
                } catch (Throwable ignored) { }
                if (prev != null) prev.uncaughtException(t, e);
            }
        });
    }

    static String last(Context c) {
        return c.getSharedPreferences("crash", Context.MODE_PRIVATE).getString("last", "");
    }

    static void clear(Context c) {
        c.getSharedPreferences("crash", Context.MODE_PRIVATE).edit().clear().apply();
    }
}
