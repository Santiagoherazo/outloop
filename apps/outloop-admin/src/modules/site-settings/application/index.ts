import type { ISiteSettingsRepository, SiteSettings } from '@outloop/domain'
import { ValidationError } from '@outloop/domain'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export class GetSiteSettings {
  constructor(private readonly repo: ISiteSettingsRepository) {}

  async execute(): Promise<SiteSettings> {
    return this.repo.get()
  }
}

function validate(updates: Partial<Omit<SiteSettings, 'updatedAt'>>): void {
  if (updates.siteName !== undefined && !updates.siteName.trim()) {
    throw new ValidationError('El nombre del sitio no puede estar vacío', 'siteName')
  }
  if (updates.supportEmail && !EMAIL_RE.test(updates.supportEmail)) {
    throw new ValidationError('El correo de soporte no es válido', 'supportEmail')
  }
  if (updates.primaryColor && !HEX_COLOR_RE.test(updates.primaryColor)) {
    throw new ValidationError('El color debe ser un hex válido (ej. #FFD23F)', 'primaryColor')
  }
}

export class UpdateSiteSettings {
  constructor(private readonly repo: ISiteSettingsRepository) {}

  async execute(updates: Partial<Omit<SiteSettings, 'updatedAt'>>): Promise<void> {
    validate(updates)
    await this.repo.update(updates)
  }
}
