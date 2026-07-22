package com.outloop.app;

import android.os.Bundle;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.BridgeActivity;

import java.util.concurrent.TimeUnit;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppIconPlugin.class);
        super.onCreate(savedInstanceState);
        scheduleAppIconWorker();
        scheduleAppUpdateWorker();
    }

    /**
     * Registra el chequeo de ícono en background (ver AppIconWorker).
     * ExistingPeriodicWorkPolicy.KEEP: si ya había un trabajo
     * programado de una apertura anterior, lo deja como está en vez de
     * reiniciar el conteo del intervalo cada vez que se abre la app.
     * 30 min replica el intervalo que ya usaba AppIconSync.tsx en
     * foreground — WorkManager no permite bajar de 15.
     */
    private void scheduleAppIconWorker() {
        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();

        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                AppIconWorker.class, 30, TimeUnit.MINUTES
            )
            .setConstraints(constraints)
            .build();

        WorkManager.getInstance(this)
            .enqueueUniquePeriodicWork("app-icon-sync", ExistingPeriodicWorkPolicy.KEEP, request);
    }

    /**
     * Registra el chequeo de actualizaciones en background (ver
     * AppUpdateWorker) — antes esto solo pasaba con la app abierta
     * (UpdateGate.tsx), así que alguien que no abriera la app en varios
     * días se quedaba sin enterarse de una versión obligatoria. 6 horas
     * alcanza de sobra: a diferencia del ícono (que puede tener ventanas
     * de fecha ajustadas), las versiones nuevas no cambian tan seguido,
     * y no vale la pena gastar más batería revisando más seguido.
     */
    private void scheduleAppUpdateWorker() {
        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();

        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                AppUpdateWorker.class, 6, TimeUnit.HOURS
            )
            .setConstraints(constraints)
            .build();

        WorkManager.getInstance(this)
            .enqueueUniquePeriodicWork("app-update-check", ExistingPeriodicWorkPolicy.KEEP, request);
    }
}
