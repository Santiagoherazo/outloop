import { describe, it, expect, beforeEach } from 'vitest'
import { UploadIconVariant, ActivateIconVariant, ScheduleIconVariant, DeleteIconVariant } from '../index'
import type { AppIconVariant, IAppIconVariantRepository } from '@outloop/domain'

function makeVariant(overrides: Partial<AppIconVariant> = {}): AppIconVariant {
  return {
    key: 'default',
    name: 'Outloop clásico',
    description: null,
    foregroundUrl: null,
    backgroundColor: '#FFFFFF',
    bundled: true,
    status: 'bundled',
    active: true,
    autoStartAt: null,
    autoEndAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01',
    updatedAt: null,
    ...overrides,
  }
}

class FakeRepo implements IAppIconVariantRepository {
  variants: AppIconVariant[] = [makeVariant()]

  async findAll() { return this.variants }
  async create(input: Parameters<IAppIconVariantRepository['create']>[0]) {
    this.variants.push(makeVariant({
      key: input.key, name: input.name, bundled: false, status: 'pending', active: false,
      foregroundUrl: input.foregroundUrl ?? null,
    }))
  }
  async update(key: string, updates: Parameters<IAppIconVariantRepository['update']>[1]) {
    const v = this.variants.find((x) => x.key === key)
    if (v) Object.assign(v, updates)
  }
  async setActive(key: string) {
    this.variants.forEach((v) => { v.active = v.key === key })
  }
  async markBundled(key: string) {
    const v = this.variants.find((x) => x.key === key)
    if (v) { v.bundled = true; v.status = 'bundled' }
  }
  async delete(key: string) {
    this.variants = this.variants.filter((x) => x.key !== key)
  }
  async uploadArt() { return 'https://example.com/fake.png' }
}

describe('UploadIconVariant', () => {
  let repo: FakeRepo
  beforeEach(() => { repo = new FakeRepo() })

  it('rejects an invalid key', async () => {
    await expect(new UploadIconVariant(repo).execute({
      key: 'Navidad 2026', name: 'Navidad', file: new Blob(), filename: 'x.png',
    })).rejects.toThrow(/key/i)
  })

  it('rejects a duplicate key', async () => {
    await expect(new UploadIconVariant(repo).execute({
      key: 'default', name: 'Dup', file: new Blob(), filename: 'x.png',
    })).rejects.toThrow(/ya existe/i)
  })

  it('creates a pending, non-bundled variant', async () => {
    await new UploadIconVariant(repo).execute({
      key: 'navidad_2026', name: 'Navidad', file: new Blob(), filename: 'x.png',
    })
    const created = repo.variants.find((v) => v.key === 'navidad_2026')
    expect(created?.bundled).toBe(false)
    expect(created?.status).toBe('pending')
  })
})

describe('ActivateIconVariant', () => {
  it('refuses to activate a variant that is not bundled yet', async () => {
    const repo = new FakeRepo()
    repo.variants.push(makeVariant({ key: 'pending_one', bundled: false, status: 'pending', active: false }))
    await expect(new ActivateIconVariant(repo).execute('pending_one')).rejects.toThrow(/empaquetada/i)
  })

  it('activates a bundled variant', async () => {
    const repo = new FakeRepo()
    repo.variants.push(makeVariant({ key: 'evento', active: false, sortOrder: 1 }))
    await new ActivateIconVariant(repo).execute('evento')
    expect(repo.variants.find((v) => v.key === 'evento')?.active).toBe(true)
    expect(repo.variants.find((v) => v.key === 'default')?.active).toBe(false)
  })
})

describe('ScheduleIconVariant', () => {
  it('rejects a window where start is after end', async () => {
    const repo = new FakeRepo()
    await expect(new ScheduleIconVariant(repo).execute('default', {
      autoStartAt: '2026-12-31T00:00:00Z', autoEndAt: '2026-12-01T00:00:00Z',
    })).rejects.toThrow(/anterior/i)
  })
})

describe('DeleteIconVariant', () => {
  it('refuses to delete the currently active variant', async () => {
    const repo = new FakeRepo()
    await expect(new DeleteIconVariant(repo).execute('default')).rejects.toThrow(/activa/i)
  })
})
