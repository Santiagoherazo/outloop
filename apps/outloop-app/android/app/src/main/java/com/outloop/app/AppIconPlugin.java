package com.outloop.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente JS → {@link AppIconManager}. Ver ese archivo para la lógica
 * real de switching — acá solo queda lo que es específico de correr
 * disparado desde la app en foreground: matar el proceso a propósito
 * para forzar que el launcher refresque el ícono.
 *
 * (El chequeo en background, con la app cerrada, corre aparte en
 * {@link AppIconWorker} vía WorkManager — ese NO mata el proceso,
 * porque normalmente no hay proceso corriendo cuando se dispara.)
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    @PluginMethod
    public void setIcon(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("Falta el parámetro 'key'");
            return;
        }
        boolean silent = call.getBoolean("silent", false);

        AppIconManager.Result result = AppIconManager.applyIcon(getContext(), key);

        if (result == AppIconManager.Result.NOT_BUNDLED) {
            // No es un error de verdad: esta variante todavía no está
            // empaquetada en este build. El lado web decide qué hacer
            // (típicamente: no reintentar hasta la próxima actualización).
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("reason", "not_bundled");
            ret.put("key", key);
            call.resolve(ret);
            return;
        }

        if (result == AppIconManager.Result.FAILED) {
            call.reject("No se pudo activar el ícono nuevo");
            return;
        }

        boolean changed = result == AppIconManager.Result.CHANGED;
        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("key", key);
        ret.put("changed", changed);
        call.resolve(ret);

        if (!changed) return;

        // A propósito NO se usa DONT_KILL_APP en AppIconManager: con ese
        // flag, muchos launchers (Samsung One UI, MIUI, y hasta algunos
        // stock) no redibujan el ícono del escritorio mientras el proceso
        // sigue vivo. Sin el flag, Android PUEDE matar el proceso al
        // aplicar el cambio — pero no lo garantiza, así que forzamos acá
        // el reinicio a mano para que el ícono cambie siempre, no solo
        // quedó bien decidir. El delay (300ms) es para que call.resolve()
        // de arriba alcance a viajar de vuelta al lado web antes de que
        // el proceso muera.
        //
        // `silent` decide qué pasa DESPUÉS del kill:
        //
        // - silent=false (llamada con la app en foreground): sin esto el
        //   usuario quedaba tirado en el home screen después del kill.
        //   Programamos un auto-relanzamiento (ver scheduleAutoRelaunch)
        //   para que se sienta como una recarga rápida, no como que "la
        //   app se cerró sola".
        //
        // - silent=true (el lado web solo llama así cuando ya sabe que
        //   la app está en background — ver AppIconSync.tsx, que espera
        //   a `visibilitychange`): acá el kill ya es 100% invisible
        //   porque el usuario no está mirando la pantalla, así que NO
        //   hay que relanzar nada. Al contrario: forzar que la app
        //   vuelva a foreground sería peor que no tocar nada — el
        //   usuario la dejó atrás a propósito (cambió de app, fue al
        //   home) y de repente se le vuelve a poner adelante. La
        //   próxima vez que la abra a mano, arranca en frío con el
        //   ícono nuevo ya aplicado — indistinguible de una apertura
        //   normal.
        if (!silent) {
            scheduleAutoRelaunch();
        }

        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            Process.killProcess(Process.myPid());
        }, 300);
    }

    /**
     * Programa que la app se reabra sola ~600ms después de esta llamada.
     * Usa una alarma inexacta (`AlarmManager.set`, no `setExact`/
     * `setExactAndAllowWhileIdle`) a propósito: no necesitamos precisión
     * al milisegundo, y así evitamos requerir el permiso
     * SCHEDULE_EXACT_ALARM en Android 12+ solo para esto.
     *
     * Si por lo que sea no se puede armar el relanzamiento (ej.
     * getLaunchIntentForPackage devuelve null, o no hay AlarmManager),
     * no abortamos el cambio de ícono — simplemente el usuario vuelve a
     * quedar en el caso anterior (tiene que reabrir a mano). Preferible
     * a no aplicar el ícono.
     */
    private void scheduleAutoRelaunch() {
        try {
            Context context = getContext();
            Intent relaunchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (relaunchIntent == null) return;
            relaunchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, relaunchIntent, flags);

            AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (alarmManager == null) return;

            alarmManager.set(
                AlarmManager.ELAPSED_REALTIME,
                SystemClock.elapsedRealtime() + 600,
                pendingIntent
            );
        } catch (Exception e) {
            Log.w("AppIconPlugin", "No se pudo programar el auto-relaunch, la app quedará cerrada tras el cambio de ícono: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getIcon(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("key", AppIconManager.getCurrentKey(getContext()));
        call.resolve(ret);
    }

    /** Devuelve las keys que este build sabe aplicar sin necesitar una nueva versión. */
    @PluginMethod
    public void listBundledKeys(PluginCall call) {
        JSObject ret = new JSObject();
        JSArray keys = new JSArray();
        for (String key : AppIconManager.BUNDLED_ALIASES.keySet()) {
            keys.put(key);
        }
        ret.put("keys", keys);
        call.resolve(ret);
    }
}
