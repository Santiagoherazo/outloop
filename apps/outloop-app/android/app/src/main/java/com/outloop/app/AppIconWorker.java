package com.outloop.app;

import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;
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
 * Antes, el único lugar que revisaba si había que cambiar el ícono era
 * `AppIconSync.tsx` (JS) — y solo corría con la app abierta (al montar
 * + cada 30 min mientras seguía abierta). Si la ventana programada de
 * una variante (`auto_start_at`) arrancaba con la app cerrada, nadie
 * se enteraba hasta la próxima vez que alguien la abriera.
 *
 * Este Worker cubre ese caso: WorkManager lo dispara periódicamente
 * (ver el registro en MainActivity) incluso con la app cerrada, sin
 * depender de Firebase/push — es 100% local al dispositivo. Hace un
 * GET liviano a Supabase REST, y si la variante activa+bundled cambió,
 * aplica el switch de una — sin matar ningún proceso (normalmente no
 * hay ninguno corriendo cuando esto se dispara).
 */
public class AppIconWorker extends Worker {

    private static final String TAG = "AppIconWorker";

    public AppIconWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        String baseUrl = context.getString(R.string.supabase_url);
        String anonKey = context.getString(R.string.supabase_anon_key);

        if (baseUrl == null || baseUrl.isEmpty() || baseUrl.contains("PENDIENTE")) {
            // Build local sin credenciales reales (ver supabase_config.xml) —
            // no hay nada que consultar, no tiene sentido reintentar.
            return Result.success();
        }

        String url = baseUrl + "/rest/v1/app_icon_variants?select=key&active=eq.true&bundled=eq.true&limit=1";
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("apikey", anonKey);
            conn.setRequestProperty("Authorization", "Bearer " + anonKey);
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(10_000);

            int status = conn.getResponseCode();
            if (status != 200) {
                Log.w(TAG, "Supabase respondió " + status + ", se reintenta en el próximo ciclo");
                return Result.retry();
            }

            StringBuilder body = new StringBuilder();
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            String line;
            while ((line = reader.readLine()) != null) body.append(line);
            reader.close();

            JSONArray rows = new JSONArray(body.toString());
            if (rows.length() == 0) return Result.success();

            JSONObject row = rows.getJSONObject(0);
            String key = row.optString("key", null);
            if (key == null || key.isEmpty()) return Result.success();

            AppIconManager.applyIcon(context, key);
            return Result.success();
        } catch (Exception e) {
            Log.w(TAG, "No se pudo chequear el ícono en background: " + e.getMessage());
            return Result.retry();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
