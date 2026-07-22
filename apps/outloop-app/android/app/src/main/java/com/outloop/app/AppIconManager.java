package com.outloop.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;

import java.util.HashMap;
import java.util.Map;

/**
 * Lógica de switching de `activity-alias` compartida entre
 * {@link AppIconPlugin} (disparado desde JS, con la app en foreground)
 * y {@link AppIconWorker} (background, corre aunque la app esté
 * cerrada). Antes esto vivía duplicado a mano en el plugin — sacarlo
 * acá evita que las dos rutas de aplicar el ícono diverjan.
 *
 * BUNDLED_ALIASES es la fuente de verdad de qué `key` (tal como vive
 * en `app_icon_variants` en Supabase) corresponde a qué
 * `<activity-alias>` del manifest. Agregar una variante nueva:
 * agregar el alias en AndroidManifest.xml + una entrada acá con la
 * misma key.
 */
final class AppIconManager {

    private static final String PREFS = "app_icon_plugin";
    private static final String PREF_CURRENT_KEY = "current_icon_key";
    static final String DEFAULT_KEY = "default";

    static final Map<String, String> BUNDLED_ALIASES = new HashMap<>();
    static {
        BUNDLED_ALIASES.put("default", ".AppIconDefault");
        BUNDLED_ALIASES.put("test3", ".AppIconTest3");
        BUNDLED_ALIASES.put("evento", ".AppIconEvento");
        BUNDLED_ALIASES.put("test2", ".AppIconTest2");
        BUNDLED_ALIASES.put("test4", ".AppIconTest4");
    }

    private AppIconManager() {}

    static String getCurrentKey(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return prefs.getString(PREF_CURRENT_KEY, DEFAULT_KEY);
    }

    private static void setCurrentKey(Context context, String key) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(PREF_CURRENT_KEY, key).apply();
    }

    enum Result { CHANGED, ALREADY_ACTIVE, NOT_BUNDLED, FAILED }

    /**
     * Aplica `key` como ícono activo (habilita su alias, deshabilita los
     * demás). No mata el proceso — eso es decisión de quien llama (el
     * plugin sí lo hace, para forzar el refresh del launcher con la app
     * en foreground; el Worker en background no lo necesita porque la
     * app normalmente ni está corriendo cuando el Worker se dispara).
     */
    static Result applyIcon(Context context, String key) {
        String targetAlias = BUNDLED_ALIASES.get(key);
        if (targetAlias == null) return Result.NOT_BUNDLED;

        if (key.equals(getCurrentKey(context))) return Result.ALREADY_ACTIVE;

        PackageManager pm = context.getPackageManager();
        String packageName = context.getPackageName();

        // DONT_KILL_APP es clave acá: sin este flag, Android puede matar
        // el proceso en ESTA MISMA llamada, antes de que el código llegue
        // al loop de abajo que deshabilita los alias viejos — dejando
        // más de un activity-alias habilitado a la vez (el launcher se ve
        // "pegado" tratando de reconciliar dos íconos para la misma app)
        // y, si `setCurrentKey()` no llegó a persistirse antes del kill,
        // provocando que el próximo chequeo (cada 30 min, o el próximo
        // ciclo de AppIconWorker) crea que TODAVÍA falta aplicar el
        // cambio y dispare otro kill — un ciclo que se siente como que
        // "la app se pone lenta" en general, no solo al cambiar el ícono.
        // El kill real y controlado lo hace a propósito AppIconPlugin
        // DESPUÉS de que esta función termina — acá nunca debe matar
        // nada por su cuenta.
        ComponentName target = new ComponentName(packageName, packageName + targetAlias);
        try {
            pm.setComponentEnabledSetting(target, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        } catch (Exception e) {
            return Result.FAILED;
        }
        setCurrentKey(context, key);

        for (Map.Entry<String, String> entry : BUNDLED_ALIASES.entrySet()) {
            if (entry.getKey().equals(key)) continue;
            ComponentName component = new ComponentName(packageName, packageName + entry.getValue());
            try {
                pm.setComponentEnabledSetting(component, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
            } catch (Exception ignored) {
                // No aborta — el cambio importante ya quedó aplicado arriba.
            }
        }

        return Result.CHANGED;
    }
}
