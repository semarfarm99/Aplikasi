package com.semarfarm.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private WebView webView;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 8401;
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,WindowManager.LayoutParams.FLAG_FULLSCREEN);
        webView=new WebView(this); webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true); webView.getSettings().setDatabaseEnabled(true);
        webView.addJavascriptInterface(new NativePushBridge(),"SemarNativePush");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                Uri uri=request.getUrl();String scheme=uri.getScheme();
                if("tel".equals(scheme)||"mailto".equals(scheme)||"whatsapp".equals(scheme)){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}return true;
                }return false;
            }
            @Override public void onPageFinished(WebView view,String url){super.onPageFinished(view,url);sendStoredToken();showFirstLaunchNotificationPermission();}
        });
        setContentView(webView);webView.loadUrl(BuildConfig.APP_URL);
    }
    private void showFirstLaunchNotificationPermission(){
        android.content.SharedPreferences prefs=getSharedPreferences("semarfarm_push",MODE_PRIVATE);
        if(prefs.getBoolean("first_notification_prompt_checked",false))return;
        prefs.edit().putBoolean("first_notification_prompt_checked",true).apply();
        if(Build.VERSION.SDK_INT>=33){
            if(ContextCompat.checkSelfPermission(this,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                webView.postDelayed(()->ActivityCompat.requestPermissions(this,new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFICATION_PERMISSION_REQUEST),900);
            }
        }else{
            fetchToken();
        }
    }
    private void sendStoredToken(){
        String token=getSharedPreferences("semarfarm_push",MODE_PRIVATE).getString("fcm_token","");
        if(token.isEmpty()||webView==null)return;
        String safe=token.replace("\\","\\\\").replace("'","\\'");
        webView.post(()->webView.evaluateJavascript("window.SEMARFARM_PUSH&&window.SEMARFARM_PUSH.nativeTokenReady('"+safe+"')",null));
    }
    private class NativePushBridge{
        @JavascriptInterface public boolean isNative(){return true;}
        @JavascriptInterface public String getToken(){return getSharedPreferences("semarfarm_push",MODE_PRIVATE).getString("fcm_token","");}
        @JavascriptInterface public void enablePush(){runOnUiThread(()->{
            if(Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(MainActivity.this,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                ActivityCompat.requestPermissions(MainActivity.this,new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFICATION_PERMISSION_REQUEST);
            else fetchToken();
        });}
        @JavascriptInterface public boolean isEnabled(){return getSharedPreferences("semarfarm_push",MODE_PRIVATE).getBoolean("enabled",false);}
        @JavascriptInterface public void testNotification(){runOnUiThread(()->{
            if(Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(MainActivity.this,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){enablePush();return;}
            android.app.NotificationManager nm=(android.app.NotificationManager)getSystemService(NOTIFICATION_SERVICE);
            if(Build.VERSION.SDK_INT>=26){
                android.app.NotificationChannel channel=new android.app.NotificationChannel("semarfarm_alerts_v3_sound","SEMARfarm Notifikasi",android.app.NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Peringatan aktivitas dan pembaruan SEMARfarm");
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[]{0,250,120,250});
                channel.setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI,
                    new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                nm.createNotificationChannel(channel);
            }
            android.app.Notification n=new androidx.core.app.NotificationCompat.Builder(MainActivity.this,"semarfarm_alerts_v3_sound").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("SEMARfarm — Tes").setContentText("Notifikasi lokal Android berhasil.").setDefaults(androidx.core.app.NotificationCompat.DEFAULT_SOUND|androidx.core.app.NotificationCompat.DEFAULT_VIBRATE).setAutoCancel(true).build();
            nm.notify(8402,n);
        });}
        @JavascriptInterface public void disablePush(){getSharedPreferences("semarfarm_push",MODE_PRIVATE).edit().putBoolean("enabled",false).apply();}
    }
    private void fetchToken(){
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task->{
            if(task.isSuccessful()&&task.getResult()!=null){
                getSharedPreferences("semarfarm_push",MODE_PRIVATE).edit().putString("fcm_token",task.getResult()).putBoolean("enabled",true).apply();sendStoredToken();
            }else if(webView!=null)webView.evaluateJavascript("window.SEMARFARM_PUSH&&window.SEMARFARM_PUSH.nativeTokenError('FCM token gagal dibuat')",null);
        });
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode==NOTIFICATION_PERMISSION_REQUEST){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)fetchToken();
            else if(webView!=null)webView.evaluateJavascript("window.SEMARFARM_PUSH&&window.SEMARFARM_PUSH.nativeTokenError('Izin notifikasi Android ditolak')",null);
        }
    }
    @Override protected void onResume(){super.onResume();sendStoredToken();
        // Recover FCM if notification permission was enabled later in Android Settings.
        if(Build.VERSION.SDK_INT<33||ContextCompat.checkSelfPermission(this,Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED){
            String token=getSharedPreferences("semarfarm_push",MODE_PRIVATE).getString("fcm_token","");
            if(token.isEmpty())fetchToken();
        }
    }
    @Override public void onBackPressed(){if(webView!=null&&webView.canGoBack())webView.goBack();else super.onBackPressed();}
}