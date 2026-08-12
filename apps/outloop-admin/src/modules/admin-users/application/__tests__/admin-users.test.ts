import { describe, it, expect, vi } from 'vitest'
import { ListAdmins, SearchCandidateUsers, GrantAdmin, RevokeAdmin } from '../index'
import { ValidationError, BusinessRuleError } from '@outloop/domain'
import type { IAdminRepository, AdminUser } from '@outloop/domain'

const makeAdmin = (overrides: Partial<AdminUser> = {}): AdminUser => ({
  userId: 'user-1',
  displayName: 'Ana Admin',
  username: 'ana',
  avatarUrl: null,
  grantedBy: null,
  grantedByName: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
})

function makeRepo(overrides: Partial<IAdminRepository> = {}): IAdminRepository {
  return {
    listAdmins: vi.fn().mockResolvedValue([makeAdmin()]),
    searchUsers: vi.fn().mockResolvedValue([]),
    grantAdmin: vi.fn().mockResolvedValue(undefined),
    revokeAdmin: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListAdmins', () => {
  it('returns all admins', async () => {
    const repo = makeRepo()
    const result = await new ListAdmins(repo).execute()
    expect(result).toHaveLength(1)
    expect(result[0].userId).toBe('user-1')
  })
})

describe('SearchCandidateUsers', () => {
  it('searches with a valid query', async () => {
    const repo = makeRepo({ searchUsers: vi.fn().mockResolvedValue([{ id: 'u2', displayName: 'Beto', username: 'beto', avatarUrl: null }]) })
    const result = await new SearchCandidateUsers(repo).execute('beto')
    expect(result).toHaveLength(1)
    expect(repo.searchUsers).toHaveBeenCalledWith('beto')
  })

  it('rejects a query shorter than 2 characters', async () => {
    const repo = makeRepo()
    await expect(new SearchCandidateUsers(repo).execute('a')).rejects.toThrow(ValidationError)
    expect(repo.searchUsers).not.toHaveBeenCalled()
  })

  it('trims whitespace before validating length', async () => {
    const repo = makeRepo()
    await expect(new SearchCandidateUsers(repo).execute('  a  ')).rejects.toThrow(ValidationError)
  })
})

describe('GrantAdmin', () => {
  it('grants admin to a new user', async () => {
    const repo = makeRepo()
    await new GrantAdmin(repo).execute('user-2', 'user-1')
    expect(repo.grantAdmin).toHaveBeenCalledWith('user-2', 'user-1')
  })

  it('refuses to grant admin to someone who already is one', async () => {
    const repo = makeRepo({ listAdmins: vi.fn().mockResolvedValue([makeAdmin({ userId: 'user-2' })]) })
    await expect(new GrantAdmin(repo).execute('user-2', 'user-1')).rejects.toThrow(BusinessRuleError)
    expect(repo.grantAdmin).not.toHaveBeenCalled()
  })
})

describe('RevokeAdmin', () => {
  it('revokes admin when there is more than one', async () => {
    const repo = makeRepo({ listAdmins: vi.fn().mockResolvedValue([makeAdmin({ userId: 'user-1' }), makeAdmin({ userId: 'user-2' })]) })
    await new RevokeAdmin(repo).execute('user-2')
    expect(repo.revokeAdmin).toHaveBeenCalledWith('user-2')
  })

  it('refuses to revoke the last admin', async () => {
    const repo = makeRepo({ listAdmins: vi.fn().mockResolvedValue([makeAdmin({ userId: 'user-1' })]) })
    await expect(new RevokeAdmin(repo).execute('user-1')).rejects.toThrow(BusinessRuleError)
    expect(repo.revokeAdmin).not.toHaveBeenCalled()
  })
})
