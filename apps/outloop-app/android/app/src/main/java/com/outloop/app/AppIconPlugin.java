package com.outloop.app;

import android.os.Handler;
import android.os.Looper;
import android.os.Process;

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
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            Process.killProcess(Process.myPid());
        }, 300);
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
