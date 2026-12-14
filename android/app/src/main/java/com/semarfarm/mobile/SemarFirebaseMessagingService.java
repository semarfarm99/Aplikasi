package com.semarfarm.mobile;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class SemarFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL="semarfarm_alerts_v3_sound";
    @Override public void onNewToken(String token){
        getSharedPreferences("semarfarm_push",MODE_PRIVATE).edit().putString("fcm_token",token).apply();
        Intent i=new Intent("com.semarfarm.mobile.FCM_TOKEN_REFRESHED"); i.setPackage(getPackageName()); sendBroadcast(i);
    }
    @Override public void onMessageReceived(RemoteMessage message){
        java.util.Map<String,String>d=message.getData();
        if(message.getNotification()!=null)show(message.getNotification().getTitle(),message.getNotification().getBody(),"/");
        else show(d.getOrDefault("title","SEMARfarm"),d.getOrDefault("body","Ada pembaruan"),d.getOrDefault("url","/"));
    }
    private void show(String title,String body,String url){
        NotificationManager nm=(NotificationManager)getSystemService(Context.NOTIFICATION_SERVICE);
        if(Build.VERSION.SDK_INT>=26){
            NotificationChannel channel=new NotificationChannel(CHANNEL,"SEMARfarm Notifikasi",NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Peringatan aktivitas dan pembaruan SEMARfarm");
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0,250,120,250});
            channel.setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI,
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            nm.createNotificationChannel(channel);
        }
        Intent open=new Intent(this,MainActivity.class);open.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);open.putExtra("notification_url",url);
        PendingIntent pi=PendingIntent.getActivity(this,(int)System.currentTimeMillis(),open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        androidx.core.app.NotificationCompat.Builder b=new NotificationCompat.Builder(this,CHANNEL)
          .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title==null?"SEMARfarm":title)
          .setContentText(body==null?"":body).setStyle(new NotificationCompat.BigTextStyle().bigText(body==null?"":body))
          .setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(NotificationCompat.DEFAULT_SOUND|NotificationCompat.DEFAULT_VIBRATE).setAutoCancel(true).setContentIntent(pi);
        nm.notify((int)(System.currentTimeMillis()&0x7fffffff),b.build());
    }
}