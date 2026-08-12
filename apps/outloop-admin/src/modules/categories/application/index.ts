import type { ICategoryRepository, Category, CategoryScope } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

const KEY_PATTERN = /^[a-z0-9_]+$/

function assertValidKey(key: string) {
  if (!KEY_PATTERN.test(key)) {
    throw new ValidationError(
      'La clave solo puede tener minúsculas, números y guion bajo (ej. "arte_urbano")',
      'key'
    )
  }
}

export class ListCategories {
  constructor(private readonly categoryRepo: ICategoryRepository) {}

  async execute(scope?: CategoryScope): Promise<Category[]> {
    return this.categoryRepo.findAll(scope)
  }
}

export class CreateCategory {
  constructor(private readonly categoryRepo: ICategoryRepository) {}

  async execute(input: {
    key: string
    scope: CategoryScope
    label: string
    emoji: string
    color: string
    sortOrder?: number
  }): Promise<void> {
    if (!input.label.trim()) throw new ValidationError('El nombre es obligatorio', 'label')
    if (!input.key.trim()) throw new ValidationError('La clave es obligatoria', 'key')
    assertValidKey(input.key)

    const existing = await this.categoryRepo.findAll(input.scope)
    if (existing.some(c => c.key === input.key)) {
      throw new ValidationError('Ya existe una categoría con esa clave en este ámbito', 'key')
    }

    await this.categoryRepo.create({
      ...input,
      emoji: input.emoji || '🏷️',
      color: input.color || '#3C3489',
    })
  }
}

export class UpdateCategory {
  constructor(private readonly categoryRepo: ICategoryRepository) {}

  async execute(
    key: string,
    scope: CategoryScope,
    updates: Partial<{ label: string; emoji: string; color: string; sortOrder: number }>
  ): Promise<void> {
    const all = await this.categoryRepo.findAll(scope)
    const found = all.find(c => c.key === key)
    if (!found) throw new NotFoundError('Category', key)
    if (updates.label !== undefined && !updates.label.trim()) {
      throw new ValidationError('El nombre no puede quedar vacío', 'label')
    }
    await this.categoryRepo.update(key, scope, updates)
  }
}

/** Nunca elimina filas — solo desactiva (`active=false`). Los pins y
 * venues existentes que ya usan esta categoría no se ven afectados. */
export class DeactivateCategory {
  constructor(private readonly categoryRepo: ICategoryRepository) {}

  async execute(key: string, scope: CategoryScope): Promise<void> {
    const all = await this.categoryRepo.findAll(scope)
    if (!all.find(c => c.key === key)) throw new NotFoundError('Category', key)
    await this.categoryRepo.deactivate(key, scope)
  }
}

export class ActivateCategory {
  constructor(private readonly categoryRepo: ICategoryRepository) {}

  async execute(key: string, scope: CategoryScope): Promise<void> {
    const all = await this.categoryRepo.findAll(scope)
    if (!all.find(c => c.key === key)) throw new NotFoundError('Category', key)
    await this.categoryRepo.activate(key, scope)
  }
}
