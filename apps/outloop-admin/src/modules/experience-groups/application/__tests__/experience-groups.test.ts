import { describe, it, expect, vi } from 'vitest'
import {
  ListExperienceGroups, CreateExperienceGroup, UpdateExperienceGroup, ToggleExperienceGroupActive,
  DeleteExperienceGroup, ListGroupMemberships, AddGroupMember, RemoveGroupMember,
} from '../index'
import { NotFoundError, ValidationError } from '@outloop/domain'
import type { IExperienceGroupRepository, IGroupMembershipRepository, ExperienceGroup } from '@outloop/domain'

const makeGroup = (overrides: Partial<ExperienceGroup> = {}): ExperienceGroup => ({
  id: 'group_1',
  title: 'Running Club El Poblado',
  description: null,
  venueId: 'venue_1',
  venueName: 'Bonuar',
  cadence: 'weekly',
  weekday: 6,
  meetingTime: '07:00',
  capacity: 30,
  priceCents: 25000,
  currency: 'COP',
  memberCount: 0,
  active: true,
  createdAt: '2026-01-01',
  updatedAt: null,
  ...overrides,
})

function makeGroupRepo(overrides: Partial<IExperienceGroupRepository> = {}): IExperienceGroupRepository {
  return {
    findAll: vi.fn().mockResolvedValue([makeGroup()]),
    findById: vi.fn().mockResolvedValue(makeGroup()),
    create: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function makeMembershipRepo(overrides: Partial<IGroupMembershipRepository> = {}): IGroupMembershipRepository {
  return {
    findAll: vi.fn().mockResolvedValue([]),
    findByGroup: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('ListExperienceGroups', () => {
  it('returns all groups', async () => {
    const result = await new ListExperienceGroups(makeGroupRepo()).execute()
    expect(result).toHaveLength(1)
  })
})

describe('CreateExperienceGroup', () => {
  it('creates a valid group', async () => {
    const repo = makeGroupRepo()
    await new CreateExperienceGroup(repo).execute({
      title: 'Club de lectura', cadence: 'monthly', capacity: 15, priceCents: 10000,
    })
    expect(repo.create).toHaveBeenCalled()
  })

  it('rejects an empty title', async () => {
    const repo = makeGroupRepo()
    await expect(new CreateExperienceGroup(repo).execute({
      title: '  ', cadence: 'weekly', capacity: 10, priceCents: 0,
    })).rejects.toThrow(ValidationError)
  })

  it('rejects negative capacity', async () => {
    const repo = makeGroupRepo()
    await expect(new CreateExperienceGroup(repo).execute({
      title: 'x', cadence: 'weekly', capacity: -1, priceCents: 0,
    })).rejects.toThrow(ValidationError)
  })

  it('rejects negative price', async () => {
    const repo = makeGroupRepo()
    await expect(new CreateExperienceGroup(repo).execute({
      title: 'x', cadence: 'weekly', capacity: 10, priceCents: -100,
    })).rejects.toThrow(ValidationError)
  })

  it('rejects an out-of-range weekday', async () => {
    const repo = makeGroupRepo()
    await expect(new CreateExperienceGroup(repo).execute({
      title: 'x', cadence: 'weekly', capacity: 10, priceCents: 0, weekday: 7,
    })).rejects.toThrow(ValidationError)
  })
})

describe('UpdateExperienceGroup / ToggleExperienceGroupActive / DeleteExperienceGroup', () => {
  it('updates a group', async () => {
    const repo = makeGroupRepo()
    await new UpdateExperienceGroup(repo).execute('group_1', { capacity: 40 })
    expect(repo.update).toHaveBeenCalledWith('group_1', { capacity: 40 })
  })

  it('throws NotFoundError for an unknown group', async () => {
    const repo = makeGroupRepo({ findById: vi.fn().mockResolvedValue(null) })
    await expect(new UpdateExperienceGroup(repo).execute('nope', {})).rejects.toThrow(NotFoundError)
  })

  it('toggles active state', async () => {
    const repo = makeGroupRepo()
    await new ToggleExperienceGroupActive(repo).execute('group_1', false)
    expect(repo.update).toHaveBeenCalledWith('group_1', { active: false })
  })

  it('deletes a group', async () => {
    const repo = makeGroupRepo()
    await new DeleteExperienceGroup(repo).execute('group_1')
    expect(repo.delete).toHaveBeenCalledWith('group_1')
  })
})

describe('ListGroupMemberships', () => {
  it('lists all memberships when no group is given', async () => {
    const repo = makeMembershipRepo()
    await new ListGroupMemberships(repo).execute()
    expect(repo.findAll).toHaveBeenCalled()
  })

  it('lists memberships for a specific group', async () => {
    const repo = makeMembershipRepo()
    await new ListGroupMemberships(repo).execute('group_1')
    expect(repo.findByGroup).toHaveBeenCalledWith('group_1')
  })
})

describe('AddGroupMember', () => {
  it('adds a member to an active group with capacity', async () => {
    const groupRepo = makeGroupRepo()
    const membershipRepo = makeMembershipRepo()
    await new AddGroupMember(membershipRepo, groupRepo).execute({ groupId: 'group_1', userId: 'user_1' })
    expect(membershipRepo.create).toHaveBeenCalledWith({ groupId: 'group_1', userId: 'user_1' })
  })

  it('throws NotFoundError for an unknown group', async () => {
    const groupRepo = makeGroupRepo({ findById: vi.fn().mockResolvedValue(null) })
    const membershipRepo = makeMembershipRepo()
    await expect(new AddGroupMember(membershipRepo, groupRepo).execute({ groupId: 'nope', userId: 'user_1' }))
      .rejects.toThrow(NotFoundError)
  })

  it('rejects joining an inactive group', async () => {
    const groupRepo = makeGroupRepo({ findById: vi.fn().mockResolvedValue(makeGroup({ active: false })) })
    const membershipRepo = makeMembershipRepo()
    await expect(new AddGroupMember(membershipRepo, groupRepo).execute({ groupId: 'group_1', userId: 'user_1' }))
      .rejects.toThrow(ValidationError)
  })

  it('rejects joining when the group is full', async () => {
    const groupRepo = makeGroupRepo({ findById: vi.fn().mockResolvedValue(makeGroup({ capacity: 5, memberCount: 5 })) })
    const membershipRepo = makeMembershipRepo()
    await expect(new AddGroupMember(membershipRepo, groupRepo).execute({ groupId: 'group_1', userId: 'user_1' }))
      .rejects.toThrow(ValidationError)
  })

  it('allows unlimited joins when capacity is 0', async () => {
    const groupRepo = makeGroupRepo({ findById: vi.fn().mockResolvedValue(makeGroup({ capacity: 0, memberCount: 500 })) })
    const membershipRepo = makeMembershipRepo()
    await new AddGroupMember(membershipRepo, groupRepo).execute({ groupId: 'group_1', userId: 'user_1' })
    expect(membershipRepo.create).toHaveBeenCalled()
  })
})

describe('RemoveGroupMember', () => {
  it('cancels a membership', async () => {
    const membershipRepo = makeMembershipRepo()
    await new RemoveGroupMember(membershipRepo).execute('membership_1')
    expect(membershipRepo.cancel).toHaveBeenCalledWith('membership_1')
  })
})
