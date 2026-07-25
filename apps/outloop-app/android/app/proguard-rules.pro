# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ── Capacitor: el bridge WebView↔nativo llama a los plugins por
# reflection (anotaciones @PluginMethod). Sin este -keep, R8 los borra
# o los renombra y cualquier llamada desde JS deja de encontrar el
# método nativo — falla en silencio, no tira un error obvio en build.
-keep class com.getcapacitor.** { *; }
-keep public class * extends com.getcapacitor.Plugin
-keepclassmembers public class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    public <methods>;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }

# Nuestro propio código nativo (AppIconPlugin, AppIconManager,
# AppIconWorker, PackageReplacedReceiver) — mismo motivo: PluginCall y
# WorkManager los instancian por nombre de clase, no por referencia
# directa en código Java que R8 pueda rastrear.
-keep class com.outloop.app.** { *; }

# WorkManager instancia Workers por reflection a partir del nombre de
# clase guardado en la tarea encolada.
-keep class * extends androidx.work.Worker
-keep class * extends androidx.work.ListenableWorker { public <init>(...); }
