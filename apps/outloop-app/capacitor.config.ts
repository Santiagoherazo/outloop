import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.outloop.app',
  appName: 'Outloop',
  webDir: 'out',
  // PRODUCTION: App carga desde Vercel (SSR completo, sin static export)
  // Cambiar por tu URL real de Vercel antes de compilar
  server: {
    url: 'https://outloop-cyan.vercel.app',
    cleartext: false,
    // Sin esto, cualquier link hacia *.supabase.co (ej. el <a download>
    // que UpdateGate.tsx usa para bajar el APK nuevo desde Storage)
    // sale del WebView y lo abre el navegador del sistema en vez de
    // manejarlo la propia app — es el comportamiento por defecto de
    // Capacitor con cualquier dominio que no sea el de `server.url`.
    allowNavigation: ['*.supabase.co'],
  },
  plugins: {
    Geolocation: {},
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#070c12',
      showSpinner: false,
    },
    // Notificaciones LOCALES — el propio dispositivo las muestra
    // cuando la app (todavía viva, foreground o background reciente)
    // recibe un evento nuevo por Realtime. No requieren ningún
    // servidor de push externo (a diferencia de FCM), pero por eso
    // mismo tienen un límite real: si Android ya mató el proceso de
    // la app, no hay nada corriendo que pueda mostrar la notificación
    // — para eso hace falta push real (FCM), que no está montado acá
    // a propósito. Ver hooks/useLocalNotifications.ts.
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#7c5cff',
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#070c12',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#070c12',
  },
}

export default config
