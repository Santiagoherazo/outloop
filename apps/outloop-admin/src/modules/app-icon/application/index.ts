import type { IAppIconVariantRepository, AppIconVariant } from '@outloop/domain'
import { NotFoundError, ValidationError, ConflictError } from '@outloop/domain'

const KEY_PATTERN = /^[a-z0-9_]+$/

export class ListIconVariants {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(): Promise<AppIconVariant[]> {
    return this.repo.findAll()
  }
}

/**
 * Sube arte nuevo y crea la fila en `status: 'pending'`. Nunca queda
 * activable de inmediato — Android exige que el ícono ya esté
 * empaquetado (activity-alias + mipmap) en el APK instalado, así que
 * esta variante espera a que un dev la incluya en el próximo build
 * (ver MarkVariantBundled) antes de poder activarse.
 */
export class UploadIconVariant {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(input: {
    key: string
    name: string
    description?: string | null
    backgroundColor?: string
    file: File | Blob
    filename: string
  }): Promise<void> {
    const key = input.key.trim().toLowerCase()
    if (!KEY_PATTERN.test(key)) {
      throw new ValidationError('La key solo puede tener minúsculas, números y guión bajo (ej. "navidad_2026")', 'key')
    }
    if (!input.name.trim()) throw new ValidationError('El nombre es requerido', 'name')

    const existing = await this.repo.findAll()
    if (existing.some((v) => v.key === key)) {
      throw new ConflictError(`Ya existe una variante con la key "${key}"`)
    }

    const foregroundUrl = await this.repo.uploadArt(input.file, input.filename)
    await this.repo.create({
      key,
      name: input.name.trim(),
      description: input.description ?? null,
      foregroundUrl,
      backgroundColor: input.backgroundColor ?? '#FFFFFF',
      sortOrder: existing.length,
    })
  }
}

/**
 * Reemplaza el arte (foreground PNG) de una variante que YA existe —
 * a diferencia de `UploadIconVariant`, que solo crea variantes nuevas.
 * Pensado sobre todo para "default": esa key nace `bundled = true`
 * desde el seed inicial (siempre viene en el primer release), así que
 * `UploadIconVariant` nunca puede tocarla (rechaza keys duplicadas) y
 * no existía forma de corregir su logo si quedó con arte de relleno.
 *
 * Esto solo sube el PNG nuevo al bucket `app-icons` y actualiza
 * `foreground_url` en la fila — TODAVÍA no cambia el ícono instalado.
 * Un dev debe correr después el workflow "Empaquetar variante de
 * ícono" con esta misma key (funciona tanto para variantes pendientes
 * como para "default", ver scripts/package-app-icon.mjs) para que el
 * mipmap se regenere y se publique en un build nuevo.
 */
export class ReplaceVariantArt {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(input: { key: string; file: File | Blob; filename: string }): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((v) => v.key === input.key)) throw new NotFoundError('AppIconVariant', input.key)

    const foregroundUrl = await this.repo.uploadArt(input.file, input.filename)
    await this.repo.update(input.key, { foregroundUrl })
  }
}

export class UpdateIconVariant {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(key: string, updates: Parameters<IAppIconVariantRepository['update']>[1]): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((v) => v.key === key)) throw new NotFoundError('AppIconVariant', key)
    await this.repo.update(key, updates)
  }
}

/** Programa (o quita) la ventana de fechas para que se active sola. Solo aplica a variantes bundled. */
export class ScheduleIconVariant {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(key: string, window: { autoStartAt: string | null; autoEndAt: string | null }): Promise<void> {
    const all = await this.repo.findAll()
    const variant = all.find((v) => v.key === key)
    if (!variant) throw new NotFoundError('AppIconVariant', key)
    if (!variant.bundled) {
      throw new ValidationError('Esta variante todavía no está empaquetada en un build — no se puede programar', 'key')
    }
    if (window.autoStartAt && window.autoEndAt && new Date(window.autoStartAt) >= new Date(window.autoEndAt)) {
      throw new ValidationError('La fecha de inicio debe ser anterior a la de fin', 'autoStartAt')
    }
    await this.repo.update(key, window)
  }
}

/** Activa esta variante ya mismo (la app la aplica sola la próxima vez que sincronice). Requiere bundled. */
export class ActivateIconVariant {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(key: string): Promise<void> {
    const all = await this.repo.findAll()
    const variant = all.find((v) => v.key === key)
    if (!variant) throw new NotFoundError('AppIconVariant', key)
    if (!variant.bundled) {
      throw new ValidationError(
        'Esta variante aún no está empaquetada en un build publicado — no se puede activar todavía',
        'key'
      )
    }
    await this.repo.setActive(key)
  }
}

/** El dev corre esto después de agregar el activity-alias + mipmap y publicar la nueva versión. */
export class MarkVariantBundled {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(key: string): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((v) => v.key === key)) throw new NotFoundError('AppIconVariant', key)
    await this.repo.markBundled(key)
  }
}

export class DeleteIconVariant {
  constructor(private readonly repo: IAppIconVariantRepository) {}

  async execute(key: string): Promise<void> {
    const all = await this.repo.findAll()
    const variant = all.find((v) => v.key === key)
    if (!variant) throw new NotFoundError('AppIconVariant', key)
    if (variant.active) {
      throw new ValidationError('No puedes borrar la variante actualmente activa — activa otra primero', 'key')
    }
    await this.repo.delete(key)
  }
}
