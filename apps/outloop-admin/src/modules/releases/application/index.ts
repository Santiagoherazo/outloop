import type { IAppReleaseRepository, AppRelease, ReleasePlatform } from '@outloop/domain'
import { NotFoundError, ValidationError, ConflictError } from '@outloop/domain'

export class ListReleases {
  constructor(private readonly repo: IAppReleaseRepository) {}

  async execute(platform?: ReleasePlatform): Promise<AppRelease[]> {
    const releases = await this.repo.findAll()
    return platform ? releases.filter(r => r.platform === platform) : releases
  }
}

export class PublishRelease {
  constructor(private readonly repo: IAppReleaseRepository) {}

  async execute(input: {
    platform: ReleasePlatform
    version: string
    buildNumber?: number
    minSupportedVersion?: string | null
    mandatory?: boolean
    downloadUrl?: string | null
    sizeBytes?: number
    releaseNotes?: string | null
    offpeakStartHour?: number
    offpeakEndHour?: number
    active?: boolean
  }): Promise<void> {
    if (!input.version.trim()) throw new ValidationError('La versión es requerida', 'version')
    if (!/^\d+\.\d+\.\d+$/.test(input.version.trim())) {
      throw new ValidationError('La versión debe seguir el formato semver, ej. 1.4.0', 'version')
    }
    if ((input.sizeBytes ?? 0) < 0) throw new ValidationError('El tamaño no puede ser negativo', 'sizeBytes')

    const existing = await this.repo.findAll()
    if (existing.some(r => r.platform === input.platform && r.version === input.version)) {
      throw new ConflictError(`Ya existe la versión ${input.version} para ${input.platform}`)
    }

    await this.repo.create(input)
  }
}

export class UpdateRelease {
  constructor(private readonly repo: IAppReleaseRepository) {}

  async execute(id: string, updates: Partial<{
    mandatory: boolean
    downloadUrl: string | null
    sizeBytes: number
    releaseNotes: string | null
    offpeakStartHour: number
    offpeakEndHour: number
    active: boolean
    minSupportedVersion: string | null
  }>): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some(r => r.id === id)) throw new NotFoundError('AppRelease', id)
    await this.repo.update(id, updates)
  }
}

export class ToggleReleaseActive {
  constructor(private readonly repo: IAppReleaseRepository) {}

  async execute(id: string, active: boolean): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some(r => r.id === id)) throw new NotFoundError('AppRelease', id)
    await this.repo.update(id, { active })
  }
}

export class DeleteRelease {
  constructor(private readonly repo: IAppReleaseRepository) {}

  async execute(id: string): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some(r => r.id === id)) throw new NotFoundError('AppRelease', id)
    await this.repo.delete(id)
  }
}
