import { describe, it, expect, vi } from 'vitest'
import { ListReleases, PublishRelease, UpdateRelease, ToggleReleaseActive, DeleteRelease } from '../index'
import { NotFoundError, ValidationError, ConflictError } from '@outloop/domain'
import type { IAppReleaseRepository, AppRelease } from '@outloop/domain'

const makeRelease = (overrides: Partial<AppRelease> = {}): AppRelease => ({
  id: 'rel_1',
  platform: 'android',
  version: '1.0.0',
  buildNumber: 1,
  minSupportedVersion: null,
  mandatory: false,
  downloadUrl: 'https://play.google.com/store/apps/details?id=com.outloop.app',
  sizeBytes: 25_000_000,
  releaseNotes: 'Versión inicial',
  offpeakStartHour: 2,
  offpeakEndHour: 5,
  active: true,
  publishedAt: '2026-01-01',
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

function makeRepo(overrides: Partial<IAppReleaseRepository> = {}): IAppReleaseRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makeRelease()]),
    findLatestActive: vi.fn().mockResolvedValue(makeRelease()),
    create: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListReleases', () => {
  it('filters by platform', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([makeRelease(), makeRelease({ id: 'rel_2', platform: 'web' })]) })
    const result = await new ListReleases(repo).execute('web')
    expect(result).toHaveLength(1)
    expect(result[0].platform).toBe('web')
  })
})

describe('PublishRelease', () => {
  it('publishes a valid release', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await new PublishRelease(repo).execute({ platform: 'android', version: '1.1.0', sizeBytes: 1000 })
    expect(repo.create).toHaveBeenCalled()
  })

  it('rejects a non-semver version', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await expect(new PublishRelease(repo).execute({ platform: 'android', version: 'v2' }))
      .rejects.toThrow(ValidationError)
  })

  it('rejects a duplicate platform+version', async () => {
    const repo = makeRepo()
    await expect(new PublishRelease(repo).execute({ platform: 'android', version: '1.0.0' }))
      .rejects.toThrow(ConflictError)
  })
})

describe('UpdateRelease / ToggleReleaseActive / DeleteRelease', () => {
  it('updates an existing release', async () => {
    const repo = makeRepo()
    await new UpdateRelease(repo).execute('rel_1', { mandatory: true })
    expect(repo.update).toHaveBeenCalledWith('rel_1', { mandatory: true })
  })

  it('throws NotFoundError for an unknown release', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await expect(new UpdateRelease(repo).execute('nope', {})).rejects.toThrow(NotFoundError)
  })

  it('toggles active state', async () => {
    const repo = makeRepo()
    await new ToggleReleaseActive(repo).execute('rel_1', false)
    expect(repo.update).toHaveBeenCalledWith('rel_1', { active: false })
  })

  it('deletes a release', async () => {
    const repo = makeRepo()
    await new DeleteRelease(repo).execute('rel_1')
    expect(repo.delete).toHaveBeenCalledWith('rel_1')
  })
})
