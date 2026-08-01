import type {
  IExperienceGroupRepository, IGroupMembershipRepository, ExperienceGroup, GroupMembership, GroupCadence,
} from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

export class ListExperienceGroups {
  constructor(private readonly repo: IExperienceGroupRepository) {}
  async execute(): Promise<ExperienceGroup[]> {
    return this.repo.findAll()
  }
}

export class CreateExperienceGroup {
  constructor(private readonly repo: IExperienceGroupRepository) {}

  async execute(input: {
    title: string
    description?: string | null
    venueId?: string | null
    cadence: GroupCadence
    weekday?: number | null
    meetingTime?: string | null
    capacity: number
    priceCents: number
    currency?: string
    active?: boolean
  }): Promise<void> {
    if (!input.title.trim()) throw new ValidationError('El título es requerido', 'title')
    if (input.capacity < 0) throw new ValidationError('El cupo no puede ser negativo', 'capacity')
    if (input.priceCents < 0) throw new ValidationError('El precio no puede ser negativo', 'priceCents')
    if (input.weekday != null && (input.weekday < 0 || input.weekday > 6)) {
      throw new ValidationError('El día de la semana debe estar entre 0 y 6', 'weekday')
    }
    await this.repo.create(input)
  }
}

export class UpdateExperienceGroup {
  constructor(private readonly repo: IExperienceGroupRepository) {}

  async execute(id: string, updates: Parameters<IExperienceGroupRepository['update']>[1]): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('ExperienceGroup', id)
    if (updates.capacity !== undefined && updates.capacity < 0) {
      throw new ValidationError('El cupo no puede ser negativo', 'capacity')
    }
    await this.repo.update(id, updates)
  }
}

export class ToggleExperienceGroupActive {
  constructor(private readonly repo: IExperienceGroupRepository) {}
  async execute(id: string, active: boolean): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('ExperienceGroup', id)
    await this.repo.update(id, { active })
  }
}

export class DeleteExperienceGroup {
  constructor(private readonly repo: IExperienceGroupRepository) {}
  async execute(id: string): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('ExperienceGroup', id)
    await this.repo.delete(id)
  }
}

export class ListGroupMemberships {
  constructor(private readonly membershipRepo: IGroupMembershipRepository) {}
  async execute(groupId?: string): Promise<GroupMembership[]> {
    return groupId ? this.membershipRepo.findByGroup(groupId) : this.membershipRepo.findAll()
  }
}

/** Agrega manualmente a alguien al grupo — el cobro hoy es manual, igual que el resto del billing. */
export class AddGroupMember {
  constructor(
    private readonly membershipRepo: IGroupMembershipRepository,
    private readonly groupRepo: IExperienceGroupRepository
  ) {}

  async execute(input: { groupId: string; userId: string; notes?: string | null; createdBy?: string | null }): Promise<void> {
    const group = await this.groupRepo.findById(input.groupId)
    if (!group) throw new NotFoundError('ExperienceGroup', input.groupId)
    if (!group.active) throw new ValidationError('Este grupo ya no está activo')
    if (group.capacity > 0 && group.memberCount >= group.capacity) {
      throw new ValidationError('No hay cupo disponible en este grupo')
    }
    await this.membershipRepo.create(input)
  }
}

export class RemoveGroupMember {
  constructor(private readonly membershipRepo: IGroupMembershipRepository) {}
  async execute(membershipId: string): Promise<void> {
    await this.membershipRepo.cancel(membershipId)
  }
}
