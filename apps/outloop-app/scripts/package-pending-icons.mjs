#!/usr/bin/env node
// Batch runner de package-app-icon.mjs: busca TODAS las variantes con
// bundled=false en app_icon_variants (o sea, todo lo que un admin subió
// desde /app-icon y sigue sin empaquetar) y las empaqueta una por una.
//
// Pensado para correr solo, por eso existe: lo dispara
// .github/workflows/package-app-icon-cron.yml por horario, sin que nadie
// tenga que escribir un `key` a mano. Si no hay nada pendiente, no hace
// nada (exit 0) — el workflow tampoco abre un PR vacío, create-pull-request
// se salta el paso solo cuando no hay cambios en el árbol de git.
//
// Uso:
//   node scripts/package-pending-icons.mjs
//   npm run package-pending-icons
//
// Requiere (env): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (igual que
// package-app-icon.mjs).
//
// Si una variante falla (ej. foreground_url roto, color inválido), se
// reporta y se sigue con las demás — un ícono con arte defectuoso no debe
// bloquear al resto de la cola.

import { packageVariant } from './package-app-icon.mjs'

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
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    console.error('[package-pending-icons] ❌ faltan SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY en el entorno')
    process.exit(1)
  }

  const keys = await fetchPendingKeys(supabaseUrl, serviceKey)
  if (keys.length === 0) {
    console.log('[package-pending-icons] nada pendiente por empaquetar — no hay nada que hacer.')
    return
  }

  console.log(`[package-pending-icons] ${keys.length} variante(s) pendiente(s): ${keys.join(', ')}`)

  const ok = []
  const failed = []
  for (const key of keys) {
    try {
      await packageVariant(key, { supabaseUrl, serviceKey })
      ok.push(key)
    } catch (err) {
      console.error(`[package-pending-icons] ❌ "${key}" falló: ${err.message || err}`)
      failed.push({ key, error: err.message || String(err) })
    }
  }

  console.log(`\n[package-pending-icons] Resumen: ${ok.length} empaquetada(s), ${failed.length} con error.`)
  if (ok.length) console.log(`  ✅ ${ok.join(', ')}`)
  if (failed.length) {
    console.log(`  ❌ ${failed.map((f) => f.key).join(', ')}`)
    // No hace exit(1): si al menos una variante quedó lista, igual vale la
    // pena abrir el PR con esa. Las fallidas quedan pending para el
    // siguiente run (o para que un dev las revise a mano).
  }
}

main().catch((err) => {
  console.error(`[package-pending-icons] ❌ ${err.stack || err}`)
  process.exit(1)
})
