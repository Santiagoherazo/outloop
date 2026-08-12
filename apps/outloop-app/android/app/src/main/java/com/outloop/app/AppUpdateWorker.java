package com.outloop.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Antes, la única forma de enterarse de una actualización obligatoria era
 * `UpdateGate.tsx`, que solo corre con la app ABIERTA (chequea al montar
 * y cada 5 min mientras sigue abierta) — si alguien no abría la app en
 * varios días, se quedaba en una versión vieja sin ningún aviso hasta
 * que la volviera a abrir. Mismo hueco que ya resolvimos para el ícono
 * dinámico con {@link AppIconWorker} — este Worker aplica el mismo
 * patrón acá: WorkManager lo dispara periódicamente aunque la app esté
 * cerrada, sin depender de Firebase/push, y si hay una versión nueva
 * (sobre todo si es obligatoria) deja una notificación local para que
 * el usuario no dependa de abrir la app para enterarse.
 *
 * OJO: esto NO instala nada solo — Android no permite instalar un APK
 * sin que el usuario confirme (a menos que la app sea "device owner" de
 * un MDM, que no es el caso). Lo único que hace este Worker es avisar
 * cuanto antes y dejar un acceso directo a la descarga; el resto sigue
 * pasando por la confirmación normal del sistema, igual que ya pasa hoy
 * cuando el aviso viene del lado JS con la app abierta.
 *
 * La comparación de versión usa `PackageManager.getPackageInfo(...).versionName`
 * — que solo es confiable desde que el CI empezó a inyectar el
 * `versionName` real en el APK (ver ".github/workflows/ci.yml", paso
 * "Inyectar versionName/versionCode reales en el APK"). Antes de ese
 * cambio, `versionName` quedaba hardcodeado en "1.0.0" para siempre en
 * TODOS los builds, así que cualquier comparación acá hubiera sido
 * inútil (o falsos positivos constantes).
 */
public class AppUpdateWorker extends Worker {

    private static final String TAG = "AppUpdateWorker";
    private static final String PREFS = "app_update_worker";
    private static final String PREF_LAST_NOTIFIED_VERSION = "last_notified_version";
    private static final String CHANNEL_ID = "app_updates";
    private static final int NOTIFICATION_ID = 4821;

    public AppUpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    /** Compara versiones "x.y.z" (mismo esquema que compareSemver en TS). Devuelve >0 si a > b. */
    static int compareVersions(String a, String b) {
        String[] pa = a.split("\\.");
        String[] pb = b.split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            long na = i < pa.length ? parseLongSafe(pa[i]) : 0;
            long nb = i < pb.length ? parseLongSafe(pb[i]) : 0;
            if (na != nb) return na > nb ? 1 : -1;
        }
        return 0;
    }

    private static long parseLongSafe(String s) {
        try {
            return Long.parseLong(s.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        String baseUrl = context.getString(R.string.supabase_url);
        String anonKey = context.getString(R.string.supabase_anon_key);

        if (baseUrl == null || baseUrl.isEmpty() || baseUrl.contains("PENDIENTE")) {
            return Result.success();
        }

        HttpURLConnection conn = null;
        try {
            if (!isModuleEnabled(baseUrl, anonKey)) return Result.success();

            String currentVersion = getInstalledVersionName(context);
            if (currentVersion == null) return Result.success();

            String url = baseUrl + "/rest/v1/app_releases"
                + "?select=version,mandatory,download_url,min_supported_version"
                + "&platform=eq.android&active=eq.true&order=published_at.desc&limit=1";
            conn = openGet(url, anonKey);

            int status = conn.getResponseCode();
            if (status != 200) {
                Log.w(TAG, "Supabase respondió " + status + ", se reintenta en el próximo ciclo");
                return Result.retry();
            }

            JSONArray rows = new JSONArray(readBody(conn));
            if (rows.length() == 0) return Result.success();

            JSONObject release = rows.getJSONObject(0);
            String releaseVersion = release.optString("version", null);
            if (releaseVersion == null) return Result.success();

            boolean mandatory = release.optBoolean("mandatory", false);
            String minSupported = release.isNull("min_supported_version") ? null : release.optString("min_supported_version", null);
            String downloadUrl = release.isNull("download_url") ? null : release.optString("download_url", null);

            boolean isNewer = compareVersions(releaseVersion, currentVersion) > 0;
            boolean belowMinSupported = minSupported != null && compareVersions(currentVersion, minSupported) < 0;

            if (!isNewer && !belowMinSupported) return Result.success();

            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String lastNotified = prefs.getString(PREF_LAST_NOTIFIED_VERSION, null);
            if (releaseVersion.equals(lastNotified)) {
                // Ya se avisó de esta versión — no hay que insistir en cada ciclo.
                return Result.success();
            }

            notifyUpdateAvailable(context, releaseVersion, mandatory || belowMinSupported, downloadUrl);
            prefs.edit().putString(PREF_LAST_NOTIFIED_VERSION, releaseVersion).apply();

            return Result.success();
        } catch (Exception e) {
            Log.w(TAG, "No se pudo chequear actualizaciones en background: " + e.getMessage());
            return Result.retry();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private boolean isModuleEnabled(String baseUrl, String anonKey) throws Exception {
        HttpURLConnection conn = null;
        try {
            String url = baseUrl + "/rest/v1/modules?select=enabled&key=eq.app_updates&limit=1";
            conn = openGet(url, anonKey);
            if (conn.getResponseCode() != 200) return true; // si falla el chequeo, no bloqueamos por las dudas
            JSONArray rows = new JSONArray(readBody(conn));
            if (rows.length() == 0) return true;
            return rows.getJSONObject(0).optBoolean("enabled", true);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private HttpURLConnection openGet(String url, String anonKey) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("GET");
        conn.setRequestProperty("apikey", anonKey);
        conn.setRequestProperty("Authorization", "Bearer " + anonKey);
        conn.setConnectTimeout(10_000);
        conn.setReadTimeout(10_000);
        return conn;
    }

    private String readBody(HttpURLConnection conn) throws Exception {
        StringBuilder body = new StringBuilder();
        BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
        String line;
        while ((line = reader.readLine()) != null) body.append(line);
        reader.close();
        return body.toString();
    }

    private String getInstalledVersionName(Context context) {
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            return info.versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return null;
        }
    }

    private void notifyUpdateAvailable(Context context, String version, boolean mandatory, String downloadUrl) {
        // En Android 13+ (API 33) postear una notificación sin el permiso
        // POST_NOTIFICATIONS concedido no debería tirar excepción gracias
        // a este chequeo, pero sí se ignora silenciosamente — coherente
        // con que este Worker nunca debe romper nada, en el peor caso
        // simplemente no hay aviso y el usuario se entera al abrir la app.
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;

        createChannelIfNeeded(context);

        Intent intent = downloadUrl != null
            ? new Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl))
            : context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (intent == null) return;
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT
            | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, intent, piFlags);

        String title = mandatory ? "Actualización obligatoria disponible" : "Nueva versión de Outloop";
        String text = mandatory
            ? "Necesitas actualizar para seguir usando la app. Toca para descargar."
            : "Hay una versión nueva (" + version + ") lista para descargar.";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            // Usa el ícono del launcher como placeholder: no hay un ícono
            // monocromático dedicado para notificaciones en el proyecto
            // todavía. Funciona, pero lo ideal a futuro es un drawable
            // simple en blanco (las notificaciones lo tintan solas).
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(text)
            .setPriority(mandatory ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException e) {
            // Permiso revocado justo entre el chequeo de arriba y este punto — no pasa nada.
            Log.w(TAG, "No se pudo notificar: " + e.getMessage());
        }
    }

    private void createChannelIfNeeded(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, "Actualizaciones de la app", NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Avisa cuando hay una versión nueva de Outloop, aunque la app esté cerrada.");
        manager.createNotificationChannel(channel);
    }
}
