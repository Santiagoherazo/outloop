#!/usr/bin/env node
// Genera src/shared/version.ts antes de cada build.
//
// Por qué a partir del commit y no de un contador de CI (ej. run number):
// el APK (build de GitHub Actions) y el sitio web (build de Vercel) se
// generan en pipelines completamente separados, pero SIEMPRE a partir del
// mismo commit cuando se trata del mismo push a main. Usando la fecha del
// commit como parte de la versión, ambos builds calculan exactamente el
// mismo número sin necesidad de coordinarse — así el `app_releases.version`
// que registra CI y el `APP_VERSION` que queda embebido en el sitio que
// Vercel sirve en vivo siempre coinciden para ese commit.
const { execSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function commitEpoch() {
  try {
    return execSync('git log -1 --format=%ct', { cwd: __dirname }).toString().trim()
  } catch {
    // Sin git (ej. tarball sin historial) — usar la hora actual como
    // fallback para no romper el build; no habrá match exacto con CI en
    // ese caso puntual, pero es mejor que fallar el build.
    return Math.floor(Date.now() / 1000).toString()
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'))
const [major, minor] = pkg.version.split('.')
const version = `${major}.${minor}.${commitEpoch()}`

const out = `// ⚠️  Archivo autogenerado por scripts/write-version.js en cada build —
// no editar a mano, los cambios se pierden en el siguiente build.
// Versión de ESTA build, para comparar contra la última publicada en
// /releases (admin) → tabla app_releases.
export const APP_VERSION = '${version}'
`

fs.writeFileSync(path.join(__dirname, '..', 'src', 'shared', 'version.ts'), out)
console.log(`[write-version] APP_VERSION = ${version}`)
