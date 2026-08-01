import { describe, it, expect, vi } from 'vitest'
import { ListPolicies, UpdatePolicy } from '../index'
import { NotFoundError, ValidationError } from '@outloop/domain'
import type { IPolicyRepository, LegalPolicy } from '@outloop/domain'

const makePolicy = (overrides: Partial<LegalPolicy> = {}): LegalPolicy => ({
  slug: 'privacy',
  title: 'Privacidad y datos',
  disclaimer: 'Plantilla informativa, revisar con un abogado.',
  sections: [{ title: '1. ¿Qué datos recolectamos?', body: ['Datos de cuenta.'] }],
  updatedAt: null,
  ...overrides,
})

function makeRepo(overrides: Partial<IPolicyRepository> = {}): IPolicyRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makePolicy()]),
    findBySlug: vi.fn().mockResolvedValue(makePolicy()),
    upsertPolicy: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListPolicies', () => {
  it('returns all policies', async () => {
    const repo = makeRepo()
    const result = await new ListPolicies(repo).execute()
    expect(result).toHaveLength(1)
    expect(result[0].slug).toBe('privacy')
  })
})

describe('UpdatePolicy', () => {
  it('updates title, disclaimer and sections', async () => {
    const repo = makeRepo()
    const sections = [{ title: '1. Datos', body: ['Correo electrónico.'] }]
    await new UpdatePolicy(repo).execute('privacy', {
      title: 'Privacidad y datos personales',
      disclaimer: null,
      sections,
    })
    expect(repo.upsertPolicy).toHaveBeenCalledWith('privacy', {
      title: 'Privacidad y datos personales',
      disclaimer: null,
      sections,
    })
  })

  it('throws NotFoundError for an unknown slug', async () => {
    const repo = makeRepo({ findAll: vi.fn().mockResolvedValue([]) })
    await expect(
      new UpdatePolicy(repo).execute('unknown', { title: 'X', disclaimer: null, sections: [] })
    ).rejects.toThrow(NotFoundError)
    expect(repo.upsertPolicy).not.toHaveBeenCalled()
  })

  it('rejects an empty title', async () => {
    const repo = makeRepo()
    await expect(
      new UpdatePolicy(repo).execute('privacy', { title: '  ', disclaimer: null, sections: [] })
    ).rejects.toThrow(ValidationError)
    expect(repo.upsertPolicy).not.toHaveBeenCalled()
  })

  it('rejects a section without a title', async () => {
    const repo = makeRepo()
    await expect(
      new UpdatePolicy(repo).execute('privacy', {
        title: 'Privacidad',
        disclaimer: null,
        sections: [{ title: '', body: ['algo'] }],
      })
    ).rejects.toThrow(ValidationError)
  })
})
