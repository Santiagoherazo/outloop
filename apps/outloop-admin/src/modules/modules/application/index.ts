import type { IModuleRepository, AppModule } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

export class ListModules {
  constructor(private readonly moduleRepo: IModuleRepository) {}

  async execute(): Promise<AppModule[]> {
    return this.moduleRepo.findAll()
  }
}

export class ToggleModule {
  constructor(private readonly moduleRepo: IModuleRepository) {}

  async execute(key: string, enabled: boolean): Promise<void> {
    const modules = await this.moduleRepo.findAll()
    const mod = modules.find(m => m.key === key)
    if (!mod) throw new NotFoundError('Module', key)
    await this.moduleRepo.updateModule(key, { enabled })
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
