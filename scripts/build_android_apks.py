"""Build signed release Android APKs for OCA Staff & OCA Student portals."""
import os
import shutil
import subprocess

TARGETS = [
    (
        'staff',
        'OCA',
        'com.ocaacademy.staff',
        'https://ocaacademy.github.io/OCA/',
        'icon-512.png',
        'OCA-Staff.apk',
    ),
    (
        'student',
        'OCA Student',
        'com.ocaacademy.student',
        'https://ocaacademy.github.io/OCA/student/',
        'student-icon-512.png',
        'OCA-Student.apk',
    ),
]


def run(cmd, cwd=None):
    """Run a shell command and fail loudly on non-zero exit."""
    print('>>>', ' '.join(cmd))
    subprocess.run(cmd, cwd=cwd, check=True)


def write_text(path, content):
    """Create parent dirs and write UTF-8 text."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)


def main():
    """Generate keystore and assemble signed release APKs for both portals."""
    os.makedirs('out-apks', exist_ok=True)
    if os.path.exists('oca-release.jks'):
        os.remove('oca-release.jks')
    run([
        'keytool', '-genkeypair', '-v',
        '-keystore', 'oca-release.jks',
        '-alias', 'oca',
        '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
        '-storepass', 'oca2569pass', '-keypass', 'oca2569pass',
        '-dname', 'CN=Oriental Culture Academy, O=OCA, C=TH',
    ])

    for tid, label, pkg, url, icon, out_name in TARGETS:
        proj = os.path.abspath(f'app-{tid}')
        shutil.rmtree(proj, ignore_errors=True)
        pkg_path = pkg.replace('.', '/')
        os.makedirs(os.path.join(proj, 'app/src/main/res/mipmap-xxxhdpi'), exist_ok=True)
        shutil.copy2(icon, os.path.join(proj, 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'))

        write_text(os.path.join(proj, 'settings.gradle'), 'rootProject.name = "OCAApp"\ninclude ":app"\n')
        write_text(
            os.path.join(proj, 'build.gradle'),
            'buildscript {\n'
            '  repositories { google(); mavenCentral() }\n'
            '  dependencies { classpath "com.android.tools.build:gradle:8.2.2" }\n'
            '}\n'
            'allprojects { repositories { google(); mavenCentral() } }\n',
        )
        write_text(
            os.path.join(proj, 'app/build.gradle'),
            f'apply plugin: "com.android.application"\n'
            f'android {{\n'
            f'  namespace "{pkg}"\n'
            f'  compileSdk 34\n'
            f'  defaultConfig {{\n'
            f'    applicationId "{pkg}"\n'
            f'    minSdk 24\n'
            f'    targetSdk 34\n'
            f'    versionCode 521\n'
            f'    versionName "5.2.1"\n'
            f'  }}\n'
            f'  signingConfigs {{\n'
            f'    release {{\n'
            f'      storeFile file("{os.path.abspath("oca-release.jks")}")\n'
            f'      storePassword "oca2569pass"\n'
            f'      keyAlias "oca"\n'
            f'      keyPassword "oca2569pass"\n'
            f'    }}\n'
            f'  }}\n'
            f'  buildTypes {{\n'
            f'    release {{\n'
            f'      signingConfig signingConfigs.release\n'
            f'      minifyEnabled false\n'
            f'    }}\n'
            f'  }}\n'
            f'}}\n',
        )
        write_text(
            os.path.join(proj, 'app/src/main/res/values/strings.xml'),
            f'<resources><string name="app_name">{label}</string></resources>\n',
        )
        write_text(
            os.path.join(proj, 'app/src/main/AndroidManifest.xml'),
            '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '  <uses-permission android:name="android.permission.INTERNET" />\n'
            '  <uses-permission android:name="android.permission.CAMERA" />\n'
            '  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n'
            '  <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />\n'
            '  <application android:label="@string/app_name" android:icon="@mipmap/ic_launcher" '
            'android:theme="@android:style/Theme.NoTitleBar" android:usesCleartextTraffic="false">\n'
            '    <activity android:name=".MainActivity" android:exported="true" '
            'android:configChanges="orientation|screenSize|keyboardHidden">\n'
            '      <intent-filter>\n'
            '        <action android:name="android.intent.action.MAIN" />\n'
            '        <category android:name="android.intent.category.LAUNCHER" />\n'
            '      </intent-filter>\n'
            '    </activity>\n'
            '    <service android:name=".OcaNotifJobService" '
            'android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false" />\n'
            '  </application>\n'
            '</manifest>\n',
        )
        write_text(
            os.path.join(proj, f'app/src/main/java/{pkg_path}/OcaNotifJobService.java'),
            f'package {pkg};\n'
            'import android.app.job.JobParameters;\n'
            'import android.app.job.JobService;\n'
            'import android.content.SharedPreferences;\n'
            'import org.json.JSONArray;\n'
            'import org.json.JSONObject;\n'
            'import java.io.BufferedReader;\n'
            'import java.io.InputStreamReader;\n'
            'import java.net.HttpURLConnection;\n'
            'import java.net.URL;\n'
            'public class OcaNotifJobService extends JobService {\n'
            '  @Override\n'
            '  public boolean onStartJob(final JobParameters params) {\n'
            '    new Thread(new Runnable() {\n'
            '      @Override\n'
            '      public void run() {\n'
            '        try {\n'
            '          SharedPreferences prefs = getSharedPreferences("oca_push_prefs", MODE_PRIVATE);\n'
            '          String sbUrl = prefs.getString("supabaseUrl", "");\n'
            '          String anonKey = prefs.getString("anonKey", "");\n'
            '          String mySid = prefs.getString("studentId", "").trim();\n'
            '          String lastTs = prefs.getString("lastNoticeTs", "");\n'
            '          if (!sbUrl.isEmpty() && !anonKey.isEmpty()) {\n'
            '            URL endpoint = new URL(sbUrl + "/rest/v1/fee_settings?key=like.student_notice:*&select=key,name,updated_at&order=updated_at.desc&limit=1");\n'
            '            HttpURLConnection conn = (HttpURLConnection) endpoint.openConnection();\n'
            '            conn.setRequestMethod("GET");\n'
            '            conn.setConnectTimeout(8000);\n'
            '            conn.setReadTimeout(8000);\n'
            '            conn.setRequestProperty("apikey", anonKey);\n'
            '            conn.setRequestProperty("Authorization", "Bearer " + anonKey);\n'
            '            if (conn.getResponseCode() == 200) {\n'
            '              BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));\n'
            '              StringBuilder sb = new StringBuilder();\n'
            '              String line;\n'
            '              while ((line = br.readLine()) != null) sb.append(line);\n'
            '              br.close();\n'
            '              JSONArray arr = new JSONArray(sb.toString());\n'
            '              if (arr.length() > 0) {\n'
            '                JSONObject row = arr.getJSONObject(0);\n'
            '                String key = row.optString("key", "");\n'
            '                String ts = row.optString("updated_at", "");\n'
            '                String title = row.optString("name", "OCA Announcement");\n'
            '                if (!ts.isEmpty() && !ts.equals(lastTs)) {\n'
            '                  boolean shouldNotify = true;\n'
            '                  String noticeId = key.startsWith("student_notice:") ? key.substring("student_notice:".length()).trim() : "";\n'
            '                  if (!noticeId.isEmpty()) {\n'
            '                    HttpURLConnection tConn = null;\n'
            '                    try {\n'
            '                      URL tUrl = new URL(sbUrl + "/rest/v1/fee_settings?key=like.student_notice_m:" + noticeId + ":tgt:*&select=name&order=key.asc");\n'
            '                      tConn = (HttpURLConnection) tUrl.openConnection();\n'
            '                      tConn.setRequestMethod("GET");\n'
            '                      tConn.setConnectTimeout(6000);\n'
            '                      tConn.setReadTimeout(6000);\n'
            '                      tConn.setRequestProperty("apikey", anonKey);\n'
            '                      tConn.setRequestProperty("Authorization", "Bearer " + anonKey);\n'
            '                      if (tConn.getResponseCode() == 200) {\n'
            '                        BufferedReader tBr = new BufferedReader(new InputStreamReader(tConn.getInputStream(), "UTF-8"));\n'
            '                        StringBuilder tSb = new StringBuilder();\n'
            '                        String tLine;\n'
            '                        while ((tLine = tBr.readLine()) != null) tSb.append(tLine);\n'
            '                        tBr.close();\n'
            '                        JSONArray tArr = new JSONArray(tSb.toString());\n'
            '                        if (tArr.length() > 0) {\n'
            '                          shouldNotify = false;\n'
            '                          StringBuilder joined = new StringBuilder();\n'
            '                          for (int ti = 0; ti < tArr.length(); ti++) {\n'
            '                            joined.append(tArr.getJSONObject(ti).optString("name", ""));\n'
            '                          }\n'
            '                          if (!mySid.isEmpty()) {\n'
            '                            String[] parts = joined.toString().split(",");\n'
            '                            for (String p : parts) {\n'
            '                              if (mySid.equals(p.trim())) { shouldNotify = true; break; }\n'
            '                            }\n'
            '                          }\n'
            '                        }\n'
            '                      }\n'
            '                    } catch (Exception ignored) { shouldNotify = false; } finally { if (tConn != null) tConn.disconnect(); }\n'
            '                  }\n'
            '                  if (shouldNotify && !lastTs.isEmpty()) {\n'
            '                    MainActivity.postOsNotification(OcaNotifJobService.this, "OCA Student", title);\n'
            '                  }\n'
            '                  prefs.edit().putString("lastNoticeTs", ts).apply();\n'
            '                }\n'
            '              }\n'
            '            }\n'
            '            conn.disconnect();\n'
            '          }\n'
            '        } catch (Exception ignored) {}\n'
            '        jobFinished(params, false);\n'
            '      }\n'
            '    }).start();\n'
            '    return true;\n'
            '  }\n'
            '  @Override\n'
            '  public boolean onStopJob(JobParameters params) { return true; }\n'
            '}\n',
        )
        write_text(
            os.path.join(proj, f'app/src/main/java/{pkg_path}/MainActivity.java'),
            f'package {pkg};\n'
            'import android.app.Activity;\n'
            'import android.app.Notification;\n'
            'import android.app.NotificationChannel;\n'
            'import android.app.NotificationManager;\n'
            'import android.app.PendingIntent;\n'
            'import android.app.job.JobInfo;\n'
            'import android.app.job.JobScheduler;\n'
            'import android.content.ComponentName;\n'
            'import android.content.Context;\n'
            'import android.content.Intent;\n'
            'import android.content.SharedPreferences;\n'
            'import android.content.pm.PackageManager;\n'
            'import android.net.Uri;\n'
            'import android.os.Build;\n'
            'import android.os.Bundle;\n'
            'import android.webkit.*;\n'
            'public class MainActivity extends Activity {\n'
            '  private static final String CHANNEL_ID = "oca_alerts";\n'
            '  private static final int REQ_NOTIF_PERM = 2001;\n'
            '  private static final int JOB_ID = 9101;\n'
            '  private WebView webView;\n'
            '  private ValueCallback<Uri[]> fileCallback;\n'
            '  public static void postOsNotification(Context ctx, String title, String body) {\n'
            '    try {\n'
            '      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);\n'
            '      if (nm == null) return;\n'
            '      if (Build.VERSION.SDK_INT >= 26) {\n'
            '        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "OCA Notifications", NotificationManager.IMPORTANCE_HIGH);\n'
            '        ch.enableVibration(true);\n'
            '        nm.createNotificationChannel(ch);\n'
            '      }\n'
            '      Intent launchIntent = new Intent(ctx, MainActivity.class);\n'
            '      launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);\n'
            '      int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);\n'
            '      PendingIntent pi = PendingIntent.getActivity(ctx, 0, launchIntent, piFlags);\n'
            '      Notification.Builder b = (Build.VERSION.SDK_INT >= 26)\n'
            '        ? new Notification.Builder(ctx, CHANNEL_ID)\n'
            '        : new Notification.Builder(ctx);\n'
            '      b.setContentTitle(title != null && !title.isEmpty() ? title : "OCA Student")\n'
            '        .setContentText(body != null ? body : "")\n'
            '        .setSmallIcon(ctx.getApplicationInfo().icon)\n'
            '        .setAutoCancel(true)\n'
            '        .setContentIntent(pi);\n'
            '      nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), b.build());\n'
            '    } catch (Exception ignored) {}\n'
            '  }\n'
            '  public class OcaAndroidBridge {\n'
            '    @JavascriptInterface\n'
            '    public boolean isAvailable() { return true; }\n'
            '    @JavascriptInterface\n'
            '    public boolean hasNotificationPermission() {\n'
            '      if (Build.VERSION.SDK_INT < 33) return true;\n'
            '      return checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;\n'
            '    }\n'
            '    @JavascriptInterface\n'
            '    public void requestNotificationPermission() {\n'
            '      runOnUiThread(new Runnable() {\n'
            '        @Override\n'
            '        public void run() {\n'
            '          if (Build.VERSION.SDK_INT >= 33 && !hasNotificationPermission()) {\n'
            '            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF_PERM);\n'
            '          } else {\n'
            '            notifyJsPermission(true);\n'
            '          }\n'
            '        }\n'
            '      });\n'
            '    }\n'
            '    @JavascriptInterface\n'
            '    public void showNotification(String title, String body) {\n'
            '      postOsNotification(MainActivity.this, title, body);\n'
            '    }\n'
            '    @JavascriptInterface\n'
            '    public void setStudentContext(String studentId, String supabaseUrl, String anonKey) {\n'
            '      SharedPreferences prefs = getSharedPreferences("oca_push_prefs", MODE_PRIVATE);\n'
            '      prefs.edit()\n'
            '        .putString("studentId", studentId != null ? studentId : "")\n'
            '        .putString("supabaseUrl", supabaseUrl != null ? supabaseUrl : "")\n'
            '        .putString("anonKey", anonKey != null ? anonKey : "")\n'
            '        .apply();\n'
            '      try {\n'
            '        JobScheduler js = (JobScheduler) getSystemService(Context.JOB_SCHEDULER_SERVICE);\n'
            '        if (js != null) {\n'
            '          JobInfo info = new JobInfo.Builder(JOB_ID, new ComponentName(MainActivity.this, OcaNotifJobService.class))\n'
            '            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)\n'
            '            .setPeriodic(15 * 60 * 1000L)\n'
            '            .setPersisted(true)\n'
            '            .build();\n'
            '          js.schedule(info);\n'
            '        }\n'
            '      } catch (Exception ignored) {}\n'
            '    }\n'
            '  }\n'
            '  private void notifyJsPermission(final boolean granted) {\n'
            '    runOnUiThread(new Runnable() {\n'
            '      @Override\n'
            '      public void run() {\n'
            '        if (webView != null) {\n'
            '          webView.evaluateJavascript("window.OcaStudentPortal && window.OcaStudentPortal.onAndroidPushPermissionResult(" + (granted ? "true" : "false") + ")", null);\n'
            '        }\n'
            '      }\n'
            '    });\n'
            '  }\n'
            '  @Override\n'
            '  public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {\n'
            '    super.onRequestPermissionsResult(requestCode, permissions, grantResults);\n'
            '    if (requestCode == REQ_NOTIF_PERM) {\n'
            '      boolean granted = grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;\n'
            '      notifyJsPermission(granted);\n'
            '    }\n'
            '  }\n'
            '  @Override\n'
            '  protected void onCreate(Bundle savedInstanceState) {\n'
            '    super.onCreate(savedInstanceState);\n'
            '    webView = new WebView(this);\n'
            '    setContentView(webView);\n'
            '    WebSettings s = webView.getSettings();\n'
            '    s.setJavaScriptEnabled(true);\n'
            '    s.setDomStorageEnabled(true);\n'
            '    s.setAllowFileAccess(true);\n'
            '    s.setMediaPlaybackRequiresUserGesture(false);\n'
            '    webView.addJavascriptInterface(new OcaAndroidBridge(), "OcaAndroidBridge");\n'
            '    webView.setWebViewClient(new WebViewClient() {\n'
            '      @Override\n'
            '      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {\n'
            '        String u = req.getUrl().toString();\n'
            '        if (u.startsWith("https://ocaacademy.github.io/OCA/")) return false;\n'
            '        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)));\n'
            '        return true;\n'
            '      }\n'
            '    });\n'
            '    webView.setWebChromeClient(new WebChromeClient() {\n'
            '      @Override\n'
            '      public void onPermissionRequest(PermissionRequest r) { r.grant(r.getResources()); }\n'
            '      @Override\n'
            '      public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {\n'
            '        fileCallback = cb;\n'
            '        startActivityForResult(p.createIntent(), 1001);\n'
            '        return true;\n'
            '      }\n'
            '    });\n'
            f'    webView.loadUrl("{url}");\n'
            '  }\n'
            '  @Override\n'
            '  protected void onActivityResult(int req, int res, Intent data) {\n'
            '    if (req == 1001 && fileCallback != null) {\n'
            '      fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));\n'
            '      fileCallback = null;\n'
            '    }\n'
            '  }\n'
            '  @Override\n'
            '  public void onBackPressed() {\n'
            '    if (webView != null && webView.canGoBack()) webView.goBack();\n'
            '    else super.onBackPressed();\n'
            '  }\n'
            '}\n',
        )
        run(['gradle', '-p', proj, 'assembleRelease'])
        shutil.copy2(os.path.join(proj, 'app/build/outputs/apk/release/app-release.apk'), os.path.join('out-apks', out_name))
        print('Built APK:', out_name)


if __name__ == '__main__':
    main()
