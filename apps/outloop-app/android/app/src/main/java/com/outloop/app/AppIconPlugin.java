package com.outloop.app;

import android.content.ComponentName;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.HashMap;
import java.util.Map;

/**
 * Cambia el ícono del launcher alternando entre `activity-alias`
 * declarados en AndroidManifest.xml (ver comentario ahí). Android no
 * permite aplicar un ícono arbitrario bajado en caliente — solo puede
 * alternar entre los que YA están empaquetados en este build, listados
 * acá en BUNDLED_ALIASES. Esa lista es la fuente de verdad de qué
 * `key` (tal como vive en la tabla `app_icon_variants` de Supabase)
 * corresponde a qué alias nativo.
 *
 * Al agregar una variante nueva al proyecto: agrega su
 * `<activity-alias>` en el manifest y una entrada más acá con la misma
 * `key` que usarás en Supabase. Sin esos dos pasos, `setIcon` para esa
 * key devuelve `{ success: false, reason: "not_bundled" }` y el lado
 * web sabe que debe esperar al próximo build en vez de reintentar.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    private static final String PREFS = "app_icon_plugin";
    private static final String PREF_CURRENT_KEY = "current_icon_key";
    private static final String DEFAULT_KEY = "default";

    // key (Supabase) -> nombre corto del activity-alias en el manifest
    private static final Map<String, String> BUNDLED_ALIASES = new HashMap<>();
    static {
        BUNDLED_ALIASES.put("default", ".AppIconDefault");
        BUNDLED_ALIASES.put("test2", ".AppIconTest2");
        BUNDLED_ALIASES.put("evento", ".AppIconEvento");
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String key = call.getString("key");
        if (key == null || key.isEmpty()) {
            call.reject("Falta el parámetro 'key'");
            return;
        }

        String targetAlias = BUNDLED_ALIASES.get(key);
        if (targetAlias == null) {
            // No es un error de verdad: simplemente esta variante todavía no
            // está empaquetada en este build. El lado web decide qué hacer
            // (típicamente: no reintentar hasta la próxima actualización).
            JSObject ret = new JSObject();
            ret.put("success", false);
            ret.put("reason", "not_bundled");
            ret.put("key", key);
            call.resolve(ret);
            return;
        }

        String currentKey = getCurrentKey();
        if (key.equals(currentKey)) {
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("key", key);
            ret.put("changed", false);
            call.resolve(ret);
            return;
        }

        PackageManager pm = getContext().getPackageManager();
        String packageName = getContext().getPackageName();

        // Habilita el alias objetivo y deshabilita todos los demás
        // bundled — exactamente uno queda activo.
        //
        // A propósito NO se usa DONT_KILL_APP acá: con ese flag, muchos
        // launchers (Samsung One UI, MIUI, y hasta algunos stock) NO
        // redibujan el ícono del escritorio mientras el proceso de la
        // app sigue vivo — el cambio queda "aplicado" a nivel del
        // sistema pero invisible hasta que el usuario cierra la app a
        // mano o reinicia el celular. Sin el flag, Android puede matar
        // el proceso al aplicar el cambio, lo que fuerza a todos los
        // launchers a refrescar el ícono de inmediato. Esto puede
        // cerrar la app justo después de cambiar de variante — es el
        // trade-off aceptado para que el ícono cambie de forma
        // confiable en todos los dispositivos, no solo en los que
        // refrescan bien en caliente.
        // Orden importante: sin DONT_KILL_APP, el sistema puede matar el
        // proceso apenas procesa CUALQUIERA de estos cambios — no
        // necesariamente al final del for. Si hubiéramos deshabilitado
        // el alias viejo primero y el proceso muere ahí, el alias nuevo
        // quedaría sin habilitarse nunca y el ícono no cambia. Por eso:
        // 1) habilitar el nuevo y persistir el key ANTES que nada más
        //    (si el proceso muere justo después de esto, ya quedó bien),
        // 2) recién después, como limpieza, deshabilitar los demás.
        ComponentName target = new ComponentName(packageName, packageName + BUNDLED_ALIASES.get(key));
        try {
            pm.setComponentEnabledSetting(target, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, 0);
        } catch (Exception e) {
            call.reject("No se pudo activar el ícono nuevo: " + e.getMessage(), e);
            return;
        }
        setCurrentKey(key);

        for (Map.Entry<String, String> entry : BUNDLED_ALIASES.entrySet()) {
            if (entry.getKey().equals(key)) continue;
            ComponentName component = new ComponentName(packageName, packageName + entry.getValue());
            try {
                pm.setComponentEnabledSetting(component, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, 0);
            } catch (Exception e) {
                // No aborta: el cambio importante (habilitar el nuevo) ya
                // quedó aplicado y persistido arriba. Si el proceso murió
                // acá, el peor caso es que quede otro alias viejo también
                // enabled hasta el próximo setIcon — no hay ícono
                // incorrecto visible, como mucho un ícono "extra" en
                // algunos launchers raros.
            }
        }

        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("key", key);
        ret.put("changed", true);
        call.resolve(ret);

        // No usar DONT_KILL_APP arriba deja que el sistema "pueda" matar el
        // proceso, pero no lo garantiza — en varios Android/fabricantes
        // decide que no hace falta (ej. si la app está en foreground) y el
        // launcher se queda con el ícono viejo en caché indefinidamente.
        // Para que el cambio se vea SIEMPRE, sin depender de esa decisión
        // del sistema, forzamos el reinicio del proceso a mano.
        //
        // El delay (300ms) es a propósito: call.resolve() de arriba tiene
        // que alcanzar a viajar de vuelta al lado web ANTES de que este
        // proceso muera, si no la promesa de setIcon() nunca se resuelve
        // en JS. AppIconSync.tsx no depende de nada después de esto, así
        // que perder el resto del ciclo de vida acá no rompe nada.
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            Process.killProcess(Process.myPid());
        }, 300);
    }

    @PluginMethod
    public void getIcon(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("key", getCurrentKey());
        call.resolve(ret);
    }

    /** Devuelve las keys que este build sabe aplicar sin necesitar una nueva versión. */
    @PluginMethod
    public void listBundledKeys(PluginCall call) {
        JSObject ret = new JSObject();
        JSArray keys = new JSArray();
        for (String key : BUNDLED_ALIASES.keySet()) {
            keys.put(key);
        }
        ret.put("keys", keys);
        call.resolve(ret);
    }

    private String getCurrentKey() {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE);
        return prefs.getString(PREF_CURRENT_KEY, DEFAULT_KEY);
    }

    private void setCurrentKey(String key) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE);
        prefs.edit().putString(PREF_CURRENT_KEY, key).apply();
    }
}
