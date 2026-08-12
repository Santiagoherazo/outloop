import type { IModuleRepository, AppModule } from '@outloop/domain'
import { NotFoundError, ValidationError, BusinessRuleError, CORE_MODULE_KEYS } from '@outloop/domain'

export class ListModules {
  constructor(private readonly moduleRepo: IModuleRepository) {}

  async execute(): Promise<AppModule[]> {
    return this.moduleRepo.findAll()
  }
}

export class ToggleModule {
  constructor(private readonly moduleRepo: IModuleRepository) {}

  // `reason` es el motivo de mantenimiento que ve el usuario cuando
  // enabled=false (ej. "Chat en mantenimiento, volvemos pronto").
  // Opcional: si no se da, la función se oculta sin aviso (igual que
  // antes). Se ignora al reactivar — updateModule limpia la razón
  // vieja automáticamente.
  async execute(key: string, enabled: boolean, reason?: string): Promise<void> {
    if (!enabled && (CORE_MODULE_KEYS as readonly string[]).includes(key)) {
      throw new BusinessRuleError(
        `"${key}" es un módulo núcleo y no se puede desactivar — es la pantalla de entrada de la app.`
      )
    }
    const modules = await this.moduleRepo.findAll()
    const mod = modules.find(m => m.key === key)
    if (!mod) throw new NotFoundError('Module', key)
    await this.moduleRepo.updateModule(key, {
      enabled,
      ...(!enabled ? { disabledReason: reason?.trim() || null } : {}),
    })
  }
}

export class UpdateModuleConfig {
  constructor(private readonly moduleRepo: IModuleRepository) {}

  async execute(key: string, config: Record<string, unknown>): Promise<void> {
    const modules = await this.moduleRepo.findAll()
    const mod = modules.find(m => m.key === key)
    if (!mod) throw new NotFoundError('Module', key)
    if (typeof config !== 'object' || config === null || Array.isArray(config)) {
      throw new ValidationError('La configuración debe ser un objeto JSON válido', 'config')
    }
    await this.moduleRepo.updateModule(key, { config })
  }
}
