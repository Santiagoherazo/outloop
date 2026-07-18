import { describe, it, expect, vi } from 'vitest'
import { ListModules, ToggleModule, UpdateModuleConfig } from '../index'
import { NotFoundError, ValidationError } from '@outloop/domain'
import type { IModuleRepository, AppModule } from '@outloop/domain'

const makeModule = (overrides: Partial<AppModule> = {}): AppModule => ({
  key: 'stories',
  name: 'Stories',
  description: 'Historias efímeras de 24h',
  enabled: true,
  userConfigurable: true,
  config: { expire_hours: 24 },
  updatedAt: null,
  ...overrides,
})

function makeRepo(overrides: Partial<IModuleRepository> = {}): IModuleRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makeModule()]),
    updateModule: vi.fn().mockResolvedValue(undefined),
    findEnabledForUser: vi.fn().mockResolvedValue([{ ...makeModule(), enabledForUser: true }]),
    updateUserSetting: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListModules', () => {
  it('returns all modules', async () => {
    const repo = makeRepo()
    const result = await new ListModules(repo).execute()
    expect(result).toHaveLength(1)
    expect(result[0].key).toBe('stories')
  })
})

describe('ToggleModule', () => {
  it('turns a module on', async () => {
    const repo = makeRepo()
    await new ToggleModule(repo).execute('stories', true)
    expect(repo.updateModule).toHaveBeenCalledWith('stories', { enabled: true })
  })

  it('turns a module off', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([makeModule(), makeModule({ key: 'live', enabled: false })]) })
    await new ToggleModule(repo).execute('live', false)
    expect(repo.updateModule).toHaveBeenCalledWith('live', { enabled: false })
  })

  it('throws NotFoundError for an unknown module key', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await expect(new ToggleModule(repo).execute('unknown', true)).rejects.toThrow(NotFoundError)
    expect(repo.updateModule).not.toHaveBeenCalled()
  })
})

describe('UpdateModuleConfig', () => {
  it('updates config with a valid object', async () => {
    const repo = makeRepo()
    await new UpdateModuleConfig(repo).execute('stories', { expire_hours: 48 })
    expect(repo.updateModule).toHaveBeenCalledWith('stories', { config: { expire_hours: 48 } })
  })

  it('throws NotFoundError for an unknown module key', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await expect(new UpdateModuleConfig(repo).execute('unknown', {})).rejects.toThrow(NotFoundError)
  })

  it('rejects a non-object config (array)', async () => {
    const repo = makeRepo()
    await expect(
      new UpdateModuleConfig(repo).execute('stories', [1, 2, 3] as unknown as Record<string, unknown>)
    ).rejects.toThrow(ValidationError)
    expect(repo.updateModule).not.toHaveBeenCalled()
  })

  it('rejects a null config', async () => {
    const repo = makeRepo()
    await expect(
      new UpdateModuleConfig(repo).execute('stories', null as unknown as Record<string, unknown>)
    ).rejects.toThrow(ValidationError)
  })
})
