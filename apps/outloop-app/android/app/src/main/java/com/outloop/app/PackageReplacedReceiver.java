package com.outloop.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;

/**
 * Se dispara automáticamente en cuanto Android termina de instalar una
 * actualización de esta app (`android.intent.action.MY_PACKAGE_REPLACED`
 * — a diferencia de la mayoría de broadcasts implícitos, este SÍ se
 * puede seguir declarando en el manifest en Android 8+; es una de las
 * excepciones documentadas, junto con BOOT_COMPLETED).
 *
 * Con el fix de AppIconManager.getCurrentKey() (ahora lee el estado
 * real de PackageManager en vez del caché) el ícono ya se termina
 * autocorrigiendo solo, así que técnicamente este receiver no es
 * imprescindible — pero sin él, alguien que actualiza la app y no la
 * vuelve a abrir enseguida se queda hasta 30 min viendo el ícono
 * default aunque el servidor diga otra cosa (el próximo ciclo de
 * AppIconWorker). Este receiver acorta esa ventana a "inmediatamente
 * después de actualizar".
 *
 * Reutiliza AppIconWorker en vez de duplicar la llamada a Supabase —
 * mismo patrón, solo que disparado una vez, ya, en vez de cada 30 min.
 */
public class PackageReplacedReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;

        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(AppIconWorker.class).build();
        WorkManager.getInstance(context.getApplicationContext()).enqueue(request);
    }
}
