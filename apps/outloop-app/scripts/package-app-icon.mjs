#!/usr/bin/env node
// Empaqueta una variante de ícono (fila en app_icon_variants) dentro del
// proyecto Android: genera los mipmaps, agrega el <activity-alias> en
// AndroidManifest.xml y marca la fila como bundled=true en Supabase.
//
// Automatiza los pasos 1 y 2 del proceso manual documentado en
// AndroidManifest.xml — el paso 3 (push a main) sigue siendo una decisión
// humana a propósito: ver la nota "POR QUÉ ESTO NO HACE PUSH SOLO" abajo.
//
// Uso:
//   node scripts/package-app-icon.mjs <key>
//   npm run package-icon -- evento_verano
//
// Requiere (env):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY   (RLS exige admin para escribir; el service
//                                 role la salta, igual que en ci.yml)
//
// Qué hace, en orden:
//   1. Lee la fila `key` de app_icon_variants (falla si no existe o si ya
//      estaba bundled=true — no hay nada que empaquetar de nuevo).
//   2. Si trae foreground_url, descarga esa imagen y genera un mipmap de
//      foreground PROPIO para la variante (ic_launcher_foreground_<key>),
//      sin tocar el foreground compartido que usan las demás variantes.
//      Si no trae foreground_url, reutiliza el foreground compartido
//      (mismo patrón que "evento": mismo logo, cambia el color de fondo).
//   3. Compone los PNG planos de fallback (pre-Android 8 / launchers que
//      no soportan adaptive-icon) en cada densidad: cuadrado y redondo.
//   4. Crea el color `ic_launcher_background_<key>` en su propio archivo
//      res/values/ic_launcher_background_<key>.xml (archivo dedicado a
//      propósito, para que dos variantes nunca choquen al mergear — ver
//      el comentario junto a COLORS_PATH más abajo).
//   5. Agrega res/mipmap-anydpi-v26/ic_launcher_<key>.xml y _round.xml.
//   6. Inserta el <activity-alias> nuevo en AndroidManifest.xml, con
//      android:enabled="false" (el admin lo activa desde el panel; ver
//      AppIconManager.java — nunca debe haber más de un alias enabled).
//   7. Marca bundled=true, status='bundled' en Supabase.
//
// Qué NO hace (a propósito):
//   - No hace `git commit` ni `git push`. Eso lo hace el workflow de
//     GitHub Actions que llama a este script (ver
//     .github/workflows/package-app-icon.yml), que abre un Pull Request
//     en vez de empujar directo a main — un cambio de ícono que ya se
//     autopublica a todos los usuarios (ver ci.yml) merece un click de
//     revisión humana antes, aunque todo el trabajo pesado ya esté hecho.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const RES_DIR = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res')
const MANIFEST_PATH = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml')
const PLUGIN_PATH = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'outloop', 'app', 'AppIconManager.java')
// Archivo histórico compartido — evento/test2/test3 todavía viven acá.
// Ya NO se le agregan colores nuevos (ver addColorResource): cada
// variante nueva recibe su PROPIO archivo values/ic_launcher_background_
// <key>.xml. Motivo: dos PRs de íconos abiertas al mismo tiempo (ej. el
// cron horario + un workflow_dispatch manual, o dos corridas del cron
// separadas por una hora con el PR anterior todavía sin mergear) siempre
// insertaban su línea en el mismo punto (justo antes de `</resources>`)
// de este mismo archivo compartido — eso es un conflicto de merge
// garantizado, no ocasional. Cuando alguien resolvía el conflicto a mano
// (o el force-push de create-pull-request pisaba una corrida anterior
// sin mergear todavía — ver el mismo problema en AndroidManifest.xml y
// AppIconManager.java, que quedan pendientes de este mismo arreglo) era
// fácil perder la línea sin que nada lo marcara — el build recién fallaba
// después, en processDebugResources, lejos de la causa real. Un archivo
// por variante nunca choca con otro: Android combina automáticamente
// todo lo que hay en res/values/.
const COLORS_PATH = path.join(RES_DIR, 'values', 'ic_launcher_background.xml')

function ownColorPath(key) {
  return path.join(RES_DIR, 'values', `ic_launcher_background_${key}.xml`)
}

// legacy = ícono plano pre-Android 8 (fallback). foreground = capa de
// adaptive-icon, siempre 2.25× el legacy — mismo ratio que ya usan
// default/evento en este proyecto (ver mipmap-*/ic_launcher_foreground.png).
const DENSITIES = {
  mdpi:    { legacy: 48,  foreground: 108 },
  hdpi:    { legacy: 72,  foreground: 162 },
  xhdpi:   { legacy: 96,  foreground: 216 },
  xxhdpi:  { legacy: 144, foreground: 324 },
  xxxhdpi: { legacy: 192, foreground: 432 },
}

// Los íconos adaptativos de Android reservan ~33% de margen alrededor del
// contenido visible ("safe zone" de 66dp sobre un lienzo de 108dp) para
// que el launcher pueda recortarlo en círculo/squircle/etc. sin cortar el
// logo. 0.62 deja ese margen sin tener que adivinar por variante.
const FOREGROUND_SAFE_ZONE_SCALE = 0.62

function fail(msg) {
  throw new Error(msg)
}

function assertHexColor(hex) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    fail(`background_color inválido: "${hex}" (esperado formato #RRGGBB)`)
  }
}

async function fetchVariant(key, supabaseUrl, serviceKey) {
  const res = await fetch(`${supabaseUrl}/rest/v1/app_icon_variants?key=eq.${encodeURIComponent(key)}&select=*`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  })
  if (!res.ok) fail(`no pude leer la variante "${key}" de Supabase (HTTP ${res.status})`)
  const rows = await res.json()
  if (rows.length === 0) fail(`no existe ninguna variante con key="${key}" en app_icon_variants`)
  return rows[0]
}

export async function markBundled(key, supabaseUrl, serviceKey) {
  const res = await fetch(`${supabaseUrl}/rest/v1/app_icon_variants?key=eq.${encodeURIComponent(key)}`, {
    method: 'PATCH',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ bundled: true, status: 'bundled', updated_at: new Date().toISOString() }),
  })
  if (!res.ok) fail(`el empaquetado local funcionó pero no pude marcar bundled=true en Supabase (HTTP ${res.status}) — hazlo a mano en /app-icon`)
}

async function downloadImage(url) {
  const res = await fetch(url)
  if (!res.ok) fail(`no pude descargar foreground_url (HTTP ${res.status}): ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

// Compone el foreground (logo, con o sin fondo transparente) centrado
// dentro de la safe zone de un lienzo transparente `size`×`size`.
async function buildForegroundLayer(sourceBuffer, size) {
  const inner = Math.round(size * FOREGROUND_SAFE_ZONE_SCALE)
  const resizedLogo = await sharp(sourceBuffer)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer()
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: resizedLogo, gravity: 'center' }])
    .png()
    .toBuffer()
}

// PNG plano de fallback: fondo de color sólido + el foreground encima,
// tal cual lo compone Android para launchers que no soportan adaptive-icon.
// El foreground que recibe siempre viene al tamaño "foreground" (2.25×
// el legacy) porque es el mismo buffer que usa la capa adaptativa — hay
// que bajarlo al tamaño legacy antes de componer, si no sharp tira
// "Image to composite must have same dimensions or smaller".
async function buildLegacyIcon(foregroundBuffer, size, backgroundHex, round) {
  const resizedForeground = await sharp(foregroundBuffer).resize(size, size).toBuffer()

  let canvas = sharp({
    create: { width: size, height: size, channels: 4, background: backgroundHex },
  }).composite([{ input: resizedForeground, gravity: 'center' }])

  if (round) {
    const circleMask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
    )
    canvas = sharp(await canvas.png().toBuffer()).composite([{ input: circleMask, blend: 'dest-in' }])
  }
  return canvas.png().toBuffer()
}

function addColorResource(key, hex) {
  const name = `ic_launcher_background_${key}`

  // Variantes viejas (evento/test2/test3) pueden seguir teniendo su color
  // en el archivo compartido — si ya está ahí, no crear uno propio también.
  const sharedXml = readFileSync(COLORS_PATH, 'utf8')
  if (sharedXml.includes(`name="${name}"`)) {
    console.log(`[package-app-icon] color ${name} ya existía en el archivo compartido, no lo toco`)
    return
  }

  const ownPath = ownColorPath(key)
  if (existsSync(ownPath)) {
    console.log(`[package-app-icon] color ${name} ya existía (archivo propio), no lo toco`)
    return
  }

  // Archivo propio de la variante: nunca choca con el de otra variante
  // en un merge, a diferencia de insertar en el archivo compartido.
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="${name}">${hex}</color>
</resources>
`
  writeFileSync(ownPath, xml)
  console.log(`[package-app-icon] ✅ res/values/ic_launcher_background_${key}.xml creado con color ${hex}`)
}

function addAdaptiveIconXml(key, foregroundRef) {
  for (const suffix of ['', '_round']) {
    const outPath = path.join(RES_DIR, 'mipmap-anydpi-v26', `ic_launcher_${key}${suffix}.xml`)
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background_${key}"/>
    <foreground android:drawable="@mipmap/${foregroundRef}"/>
</adaptive-icon>
`
    writeFileSync(outPath, xml)
  }
  console.log(`[package-app-icon] ✅ mipmap-anydpi-v26/ic_launcher_${key}(.xml|_round.xml)`)
}

function addActivityAlias(key) {
  const manifest = readFileSync(MANIFEST_PATH, 'utf8')
  const aliasName = `.AppIcon${toPascalCase(key)}`

  if (manifest.includes(`android:name="${aliasName}"`)) {
    console.log(`[package-app-icon] activity-alias ${aliasName} ya existía, no lo toco`)
    return aliasName
  }

  const block = `        <activity-alias
            android:name="${aliasName}"
            android:targetActivity=".MainActivity"
            android:icon="@mipmap/ic_launcher_${key}"
            android:roundIcon="@mipmap/ic_launcher_${key}_round"
            android:label="@string/app_name"
            android:enabled="false"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>

`
  // Se inserta justo antes del primer <provider> (siempre viene después de
  // todos los activity-alias en este manifest — ver el bloque original).
  const marker = '        <provider'
  if (!manifest.includes(marker)) fail('no encontré el marcador <provider> en AndroidManifest.xml — insértalo a mano')
  const updated = manifest.replace(marker, `${block}${marker}`)
  writeFileSync(MANIFEST_PATH, updated)
  console.log(`[package-app-icon] ✅ <activity-alias android:name="${aliasName}"> agregado (enabled=false)`)
  return aliasName
}

// AppIconManager.java tiene su propio mapa hardcodeado (BUNDLED_ALIASES) que
// traduce key de Supabase -> nombre del activity-alias nativo. Si esta
// entrada no se agrega acá, el <activity-alias> queda compilado en el APK
// pero AppIconManager nunca lo encuentra: `setIcon` devuelve
// { success: false, reason: "not_bundled" } y el ícono no cambia nunca,
// sin ningún error visible (AppIconSync.tsx falla en silencio a propósito).
// Esto fue justamente lo que se rompió antes de agregar esta función — y
// se volvió a romper cuando BUNDLED_ALIASES se movió de AppIconPlugin.java
// a AppIconManager.java sin actualizar este script (PLUGIN_PATH quedó
// apuntando al archivo viejo). Si el día de mañana ese mapa se vuelve a
// mover, hay que actualizar PLUGIN_PATH y el `marker` de acá también.
function addBundledAliasEntry(key, aliasName) {
  const java = readFileSync(PLUGIN_PATH, 'utf8')
  const entry = `BUNDLED_ALIASES.put("${key}", "${aliasName}");`

  if (java.includes(entry)) {
    console.log(`[package-app-icon] BUNDLED_ALIASES ya tenía "${key}", no lo toco`)
    return
  }

  const marker = 'BUNDLED_ALIASES.put("default", ".AppIconDefault");'
  if (!java.includes(marker)) {
    fail(`no encontré el marcador esperado en AppIconManager.java — agrega a mano: ${entry}`)
  }
  const updated = java.replace(marker, `${marker}\n        ${entry}`)
  writeFileSync(PLUGIN_PATH, updated)
  console.log(`[package-app-icon] ✅ AppIconManager.java: BUNDLED_ALIASES["${key}"] = "${aliasName}"`)
}

function toPascalCase(key) {
  return key.split(/[_-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('')
}

// Empaqueta una variante ya leída de Supabase. No valida env vars ni CLI
// args — eso es responsabilidad de quien la llama (CLI abajo, o el batch
// runner en package-pending-icons.mjs). Lanza (throw) si algo falla, para
// que un batch pueda capturar el error de una variante y seguir con las
// demás sin morir entera.
// "default" es distinta de cualquier otra variante: nace bundled=true
// desde el seed inicial (siempre viene en el primer release, la app no
// podría arrancar sin ella) y sus archivos NO siguen el patrón
// `ic_launcher_<key>.*` que usa el resto — están hardcodeados como
// `ic_launcher`/`ic_launcher_foreground` tanto en AndroidManifest.xml
// (el <application android:icon=...> base Y el alias .AppIconDefault)
// como en styles/otros recursos. Si "default" pasara por el flujo
// genérico de abajo, generaría `ic_launcher_default.png` +
// `ic_launcher_foreground_default.png` nuevos que NADIE referencia
// (addActivityAlias/addAdaptiveIconXml no tocan una entrada que ya
// existe) — quedaría el logo real generado en disco pero el ícono
// visible seguiría siendo el viejo. Por eso "default" tiene su propio
// camino: sobreescribe en el lugar los archivos compartidos
// (ic_launcher_foreground.png, ic_launcher.png, ic_launcher_round.png)
// en vez de generar unos con sufijo. Nunca toca el manifest, los
// colores ni AppIconManager.java porque no hace falta: esas referencias
// ya apuntan a los nombres correctos desde el primer release.
async function repackageDefault(variant, supabaseUrl, serviceKey) {
  if (!variant.foreground_url) {
    fail('"default" no tiene foreground_url — sube el logo real desde /app-icon (botón "Reemplazar arte") antes de correr esto')
  }
  assertHexColor(variant.background_color)
  const sourceBuffer = await downloadImage(variant.foreground_url)

  for (const [density, sizes] of Object.entries(DENSITIES)) {
    const dir = path.join(RES_DIR, `mipmap-${density}`)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

    const foregroundBuffer = await buildForegroundLayer(sourceBuffer, sizes.foreground)
    // OJO: esto también cambia el logo de cualquier otra variante que
    // reutilice el foreground compartido en vez de traer el propio
    // (hoy, "evento" — ver ic_launcher_evento.xml). Es el comportamiento
    // esperado: "evento" fue documentada desde el inicio como "mismo
    // logo, cambia el fondo".
    writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), foregroundBuffer)

    const legacy = await buildLegacyIcon(foregroundBuffer, sizes.legacy, variant.background_color, false)
    const legacyRound = await buildLegacyIcon(foregroundBuffer, sizes.legacy, variant.background_color, true)
    writeFileSync(path.join(dir, 'ic_launcher.png'), legacy)
    writeFileSync(path.join(dir, 'ic_launcher_round.png'), legacyRound)

    console.log(`[package-app-icon] ✅ mipmap-${density}: ic_launcher_foreground.png, ic_launcher.png, ic_launcher_round.png actualizados`)
  }

  // OJO: a propósito NO se marca bundled acá — "default" ya está bundled
  // desde siempre, así que no cambia nada; pero además, marcar cualquier
  // cosa antes de que el PR se mergee es justo el bug que causó tanta
  // confusión (ver nota grande al final de packageVariant). El estado
  // real de Supabase queda igual hasta que mark-icon-bundled.mjs corra
  // después del merge.
  console.log('[package-app-icon] ✅ Listo. "default" quedó con el logo real (y cualquier variante sin foreground propio, como "evento", lo hereda). Falta mergear el PR para que se vea en un build.')
  return variant
}

export async function packageVariant(key, { supabaseUrl, serviceKey }) {
  if (!/^[a-z0-9_]+$/.test(key)) fail(`key inválido: "${key}" (debe ser minúsculas/números/guion bajo, igual que en Supabase)`)

  console.log(`[package-app-icon] Empaquetando variante "${key}"...`)
  const variant = await fetchVariant(key, supabaseUrl, serviceKey)

  if (key === 'default') return repackageDefault(variant, supabaseUrl, serviceKey)

  if (variant.bundled) fail(`"${key}" ya está bundled=true — no hay nada que empaquetar`)
  assertHexColor(variant.background_color)

  const hasCustomForeground = Boolean(variant.foreground_url)
  const foregroundMipmapName = hasCustomForeground ? `ic_launcher_foreground_${key}` : 'ic_launcher_foreground'
  const sourceBuffer = hasCustomForeground ? await downloadImage(variant.foreground_url) : null

  for (const [density, sizes] of Object.entries(DENSITIES)) {
    const dir = path.join(RES_DIR, `mipmap-${density}`)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

    // Foreground: el propio si subieron arte nuevo, o el compartido si no.
    const foregroundBuffer = hasCustomForeground
      ? await buildForegroundLayer(sourceBuffer, sizes.foreground)
      : readFileSync(path.join(dir, 'ic_launcher_foreground.png'))

    if (hasCustomForeground) {
      writeFileSync(path.join(dir, `${foregroundMipmapName}.png`), foregroundBuffer)
    }

    // Fallback plano (pre-Android 8), cuadrado y redondo.
    const legacy = await buildLegacyIcon(foregroundBuffer, sizes.legacy, variant.background_color, false)
    const legacyRound = await buildLegacyIcon(foregroundBuffer, sizes.legacy, variant.background_color, true)
    writeFileSync(path.join(dir, `ic_launcher_${key}.png`), legacy)
    writeFileSync(path.join(dir, `ic_launcher_${key}_round.png`), legacyRound)

    console.log(`[package-app-icon] ✅ mipmap-${density}/ic_launcher_${key}(.png|_round.png)${hasCustomForeground ? ` + ${foregroundMipmapName}.png` : ''}`)
  }

  addColorResource(key, variant.background_color)
  addAdaptiveIconXml(key, foregroundMipmapName)
  const aliasName = addActivityAlias(key)
  addBundledAliasEntry(key, aliasName)

  // A propósito NO se llama a markBundled acá. Antes esto marcaba
  // bundled=true apenas terminaba de generar los archivos — pero en ese
  // momento el cambio todavía no existe en `main`: solo vive en el
  // working directory de este runner, esperando a que el paso "Abrir
  // Pull Request" (en package-app-icon.yml) logre pushear la rama y
  // abrir el PR, y encima ese PR todavía necesita que alguien lo
  // revise y mergee. Si algo falla en el medio (permisos del repo,
  // el PR queda sin mergear, etc.) la fila en Supabase quedaba
  // diciendo "empaquetada, se puede activar" siendo mentira — el
  // panel admin mostraba la variante lista y la app fallaba en
  // silencio con reason=not_bundled porque el APK real nunca la tuvo.
  // Ahora bundled=true lo marca un workflow aparte
  // (mark-icon-bundled.yml → scripts/mark-icon-bundled.mjs) que se
  // dispara solo cuando el PR de la rama "app-icon/<key>" se mergea de
  // verdad a main. Sigue sin ser 100% "ya está en un APK instalado"
  // (todavía falta que ci.yml termine de compilar y publicar) pero es
  // muchísimo más cerca de la realidad que marcarlo al toque.
  console.log(`[package-app-icon] ✅ "${key}" generado y el PR está por abrirse. bundled=true se va a marcar solo cuando ese PR se mergee a main (ver mark-icon-bundled.yml).`)
  return variant
}

async function main() {
  const key = process.argv[2]
  if (!key) fail('falta el key de la variante. Uso: node scripts/package-app-icon.mjs <key>')

  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) fail('faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY en el entorno')

  await packageVariant(key, { supabaseUrl, serviceKey })

  console.log('[package-app-icon]    Falta: commitear los archivos generados y hacer push a main (o abrir el PR)')
  console.log('[package-app-icon]    para que ci.yml compile el APK con esta variante incluida.')
}

// Solo corre main() si se invocó directo (`node package-app-icon.mjs key`),
// no cuando package-pending-icons.mjs lo importa como módulo.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[package-app-icon] ❌ ${err.message || err}`)
    process.exit(1)
  })
}
