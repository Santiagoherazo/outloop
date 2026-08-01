#!/usr/bin/env node
// Valida que cada variante de ícono empaquetada (scripts/package-app-icon.mjs)
// esté completa en los 4 lugares que tiene que tocar. Existe porque el
// build real de Android (job "android" en ci.yml) SOLO corre en push a
// main — no en Pull Requests — así que un PR de ícono se revisaba y
// mergeaba mirando nada más los PNG generados, y un color/alias faltante
// (ver el incidente de "test4": el color se perdió en un conflicto de
// merge entre dos corridas del cron de empaquetado) recién explotaba en
// processDebugResources DESPUÉS de mergear a main. Esto corre en
// segundos, sin SDK de Android, así que se puede meter en el job de PR.
//
// Por cada `mipmap-anydpi-v26/ic_launcher_<key>.xml` (fuente de verdad de
// qué variantes existen) verifica:
//   1. El color @color/ic_launcher_background_<key> que referencia existe
//      en algún res/values/*.xml (compartido o el archivo propio de la
//      variante).
//   2. El mipmap de foreground que referencia existe como archivo real en
//      al menos una densidad.
//   3. Hay un <activity-alias> en AndroidManifest.xml con
//      android:icon="@mipmap/ic_launcher_<key>".
//   4. Hay un BUNDLED_ALIASES.put("<key>", ...) en AppIconManager.java.
//
// Uso: node scripts/validate-app-icons.mjs
// Sale con exit 1 y un resumen legible si falta algo.

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const RES_DIR = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res')
const MANIFEST_PATH = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml')
const PLUGIN_PATH = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'outloop', 'app', 'AppIconManager.java')
const ANYDPI_DIR = path.join(RES_DIR, 'mipmap-anydpi-v26')

const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']

function discoverKeys() {
  // "default" (ic_launcher.xml / ic_launcher_round.xml) queda afuera a
  // propósito: no sigue el patrón ic_launcher_<key>.xml, ver la nota
  // grande en package-app-icon.mjs sobre por qué "default" es distinta.
  const files = readdirSync(ANYDPI_DIR).filter(
    (f) => f.endsWith('.xml') && f !== 'ic_launcher.xml' && f !== 'ic_launcher_round.xml'
  )
  const keys = new Set()
  for (const f of files) {
    const m = f.match(/^ic_launcher_([a-z0-9_]+?)(_round)?\.xml$/)
    if (m) keys.add(m[1])
  }
  return [...keys].sort()
}

function readAllValuesXml() {
  const valuesDir = path.join(RES_DIR, 'values')
  return readdirSync(valuesDir)
    .filter((f) => f.endsWith('.xml'))
    .map((f) => readFileSync(path.join(valuesDir, f), 'utf8'))
    .join('\n')
}

function main() {
  const keys = discoverKeys()
  const manifest = readFileSync(MANIFEST_PATH, 'utf8')
  const java = readFileSync(PLUGIN_PATH, 'utf8')
  const allValuesXml = readAllValuesXml()

  const problems = []

  for (const key of keys) {
    for (const suffix of ['', '_round']) {
      const xmlPath = path.join(ANYDPI_DIR, `ic_launcher_${key}${suffix}.xml`)
      if (!existsSync(xmlPath)) {
        problems.push(`"${key}": falta mipmap-anydpi-v26/ic_launcher_${key}${suffix}.xml`)
        continue
      }
      const xml = readFileSync(xmlPath, 'utf8')

      const colorMatch = xml.match(/@color\/(\S+?)"/)
      if (!colorMatch) {
        problems.push(`"${key}": ic_launcher_${key}${suffix}.xml no tiene un @color/ válido en <background>`)
      } else {
        const colorName = colorMatch[1]
        if (!allValuesXml.includes(`name="${colorName}"`)) {
          problems.push(`"${key}": referencia @color/${colorName} pero ese color no existe en ningún res/values/*.xml (¿se perdió en un merge?)`)
        }
      }

      const fgMatch = xml.match(/@mipmap\/(\S+?)"/)
      if (!fgMatch) {
        problems.push(`"${key}": ic_launcher_${key}${suffix}.xml no tiene un @mipmap/ válido en <foreground>`)
      } else {
        const fgName = fgMatch[1]
        const existsInAnyDensity = DENSITIES.some((d) =>
          existsSync(path.join(RES_DIR, `mipmap-${d}`, `${fgName}.png`))
        )
        if (!existsInAnyDensity) {
          problems.push(`"${key}": referencia @mipmap/${fgName} pero no existe ese PNG en ninguna densidad`)
        }
      }
    }

    const iconRef = `android:icon="@mipmap/ic_launcher_${key}"`
    if (!manifest.includes(iconRef)) {
      problems.push(`"${key}": falta el <activity-alias> en AndroidManifest.xml (busqué ${iconRef})`)
    }

    const aliasEntry = `BUNDLED_ALIASES.put("${key}"`
    if (!java.includes(aliasEntry)) {
      problems.push(`"${key}": falta la entrada en BUNDLED_ALIASES (AppIconManager.java) — el ícono compilaría pero setIcon() nunca lo encontraría (reason=not_bundled)`)
    }
  }

  if (problems.length > 0) {
    console.error(`❌ validate-app-icons: ${problems.length} problema(s) encontrados en ${keys.length} variante(s):\n`)
    for (const p of problems) console.error(`   - ${p}`)
    console.error('\nEsto normalmente pasa cuando dos PRs de íconos (ej. el cron horario y una corrida manual) se mergean fuera de orden y algún archivo compartido pierde una línea en el conflicto. Revisa el diff de la variante afectada en res/values/, AndroidManifest.xml y AppIconManager.java.')
    process.exit(1)
  }

  console.log(`✅ validate-app-icons: ${keys.length} variante(s) verificadas, todo consistente (${keys.join(', ')})`)
}

main()
