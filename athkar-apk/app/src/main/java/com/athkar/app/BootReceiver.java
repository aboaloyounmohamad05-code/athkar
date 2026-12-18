package com.athkar.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** يعيد جدولة التنبيهات بعد إعادة تشغيل الجهاز أو تحديث التطبيق. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        CrashLog.install(c);
        try { Reminders.rescheduleAll(c); } catch (Exception ignored) { }
        try { Prayers.scheduleNext(c); } catch (Exception ignored) { }
    }
}
