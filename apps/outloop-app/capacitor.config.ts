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
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#070c12',
      showSpinner: false,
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
