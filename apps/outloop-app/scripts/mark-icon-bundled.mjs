#!/usr/bin/env node
// Marca bundled=true, status='bundled' para variante(s) de ícono en
// Supabase. Deliberadamente separado de package-app-icon.mjs: ese script
// genera los assets y deja todo listo para un PR, pero NO sabe si ese PR
// termina mergeado — así que no le corresponde marcar nada como
// "disponible". Este script sí sabe: lo dispara mark-icon-bundled.yml
// únicamente cuando un PR de icono se mergea de verdad a main.
//
// Dos modos, porque hay dos workflows que abren PRs de ícono:
//   node scripts/mark-icon-bundled.mjs <key>
//     — para el PR de una sola variante (rama app-icon/<key>, workflow
//       "Empaquetar variante de ícono").
//   node scripts/mark-icon-bundled.mjs --pending
//     — para el PR batch del cron (rama app-icon/auto-pending), que
//       puede juntar varias variantes subidas por distintos admins en
//       una sola corrida. Marca TODAS las que sigan bundled=false —
//       son, por definición, las que ese cron ya empaquetó antes de
//       que el PR se abriera/actualizara.
//
// Requiere (env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { markBundled } from './package-app-icon.mjs'

async function fetchPendingKeys(supabaseUrl, serviceKey) {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/app_icon_variants?bundled=eq.false&select=key`,
    { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
  )
  if (!res.ok) throw new Error(`no pude listar variantes pendientes (HTTP ${res.status})`)
  const rows = await res.json()
  return rows.map((r) => r.key)
}

async function main() {
  const arg = process.argv[2]
  if (!arg) {
    console.error('Uso: node scripts/mark-icon-bundled.mjs <key>  |  --pending')
    process.exit(1)
  }

  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    console.error('Faltan SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en el entorno.')
    process.exit(1)
  }

  const keys = arg === '--pending' ? await fetchPendingKeys(supabaseUrl, serviceKey) : [arg]

  if (keys.length === 0) {
    console.log('[mark-icon-bundled] no había nada bundled=false — nada que marcar (¿doble merge, o ya se había marcado antes?).')
    return
  }

  for (const key of keys) {
    console.log(`[mark-icon-bundled] Marcando "${key}" como bundled=true (PR ya mergeado a main)...`)
    await markBundled(key, supabaseUrl, serviceKey)
  }
  console.log(`[mark-icon-bundled] ✅ ${keys.length} variante(s) marcada(s): ${keys.join(', ')}. Falta que ci.yml termine de compilar y publicar el APK con este merge.`)
}

main().catch((err) => {
  console.error(`[mark-icon-bundled] ❌ ${err.message}`)
  process.exit(1)
})
