package ai.medimind.emergency;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/**
 * Transparent Android Foreground Service for opt-in road accident monitoring.
 * Displays an ongoing notification with a direct option to stop monitoring at any time.
 */
public class AccidentForegroundService extends Service {
    public static final String CHANNEL_ID = "medimind_accident_monitor";
    public static final String ACTION_START = "ai.medimind.emergency.START_MONITORING";
    public static final String ACTION_STOP = "ai.medimind.emergency.STOP_MONITORING";
    private static final int NOTIFICATION_ID = 11201;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        Intent stopIntent = new Intent(this, AccidentForegroundService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
                this,
                0,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("MediMind Accident Protection Active")
                .setContentText("Motion & GPS monitoring enabled by your consent. Tap Stop to disable.")
                .setSmallIcon(android.R.drawable.ic_menu_compass)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(
                        null, "Stop Monitoring", stopPending).build())
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "MediMind Accident Monitoring",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Ongoing indicator when road accident monitoring is enabled.");
            NotificationManager mgr = getSystemService(NotificationManager.class);
            if (mgr != null) {
                mgr.createNotificationChannel(channel);
            }
        }
    }
}
