import type {
  ICommunityRepository, ICommunityMemberRepository, Community, CommunityStatus, CommunityMember,
} from '@outloop/domain'
import { NotFoundError, ValidationError, BusinessRuleError } from '@outloop/domain'

export class ListCommunities {
  constructor(private readonly communityRepo: ICommunityRepository) {}

  async execute(filters?: { status?: CommunityStatus }): Promise<Community[]> {
    return this.communityRepo.findAll(filters)
  }
}

export class ApproveCommunity {
  constructor(private readonly communityRepo: ICommunityRepository) {}

  async execute(id: string, approvedBy: string): Promise<void> {
    const community = await this.communityRepo.findById(id)
    if (!community) throw new NotFoundError('Community', id)
    if (community.status === 'approved') {
      throw new BusinessRuleError('Esta comunidad ya está aprobada')
    }
    await this.communityRepo.approve(id, approvedBy)
  }
}

export class RejectCommunity {
  constructor(private readonly communityRepo: ICommunityRepository) {}

  async execute(id: string, approvedBy: string, reason?: string | null): Promise<void> {
    const community = await this.communityRepo.findById(id)
    if (!community) throw new NotFoundError('Community', id)
    await this.communityRepo.reject(id, approvedBy, reason)
  }
}

export class UpdateCommunity {
  constructor(private readonly communityRepo: ICommunityRepository) {}

  async execute(id: string, updates: Partial<{
    name: string
    description: string | null
    categoryKey: string | null
    emoji: string
    capacity: number | null
  }>): Promise<void> {
    const community = await this.communityRepo.findById(id)
    if (!community) throw new NotFoundError('Community', id)
    if (updates.name !== undefined && !updates.name.trim()) {
      throw new ValidationError('El nombre no puede quedar vacío', 'name')
    }
    await this.communityRepo.update(id, updates)
  }
}

/** A diferencia de categorías, aquí sí se permite eliminar por completo
 * el grupo — pedido explícito del negocio para poder moderar comunidades
 * problemáticas o duplicadas. */
export class DeleteCommunity {
  constructor(private readonly communityRepo: ICommunityRepository) {}

  async execute(id: string): Promise<void> {
    const community = await this.communityRepo.findById(id)
    if (!community) throw new NotFoundError('Community', id)
    await this.communityRepo.delete(id)
  }
}

export class ListCommunityMembers {
  constructor(private readonly memberRepo: ICommunityMemberRepository) {}

  async execute(communityId: string): Promise<CommunityMember[]> {
    return this.memberRepo.findByCommunity(communityId)
  }
}

export class AddCommunityMember {
  constructor(
    private readonly memberRepo: ICommunityMemberRepository,
    private readonly communityRepo: ICommunityRepository
  ) {}

  async execute(communityId: string, userId: string): Promise<void> {
    const community = await this.communityRepo.findById(communityId)
    if (!community) throw new NotFoundError('Community', communityId)
    if (community.status !== 'approved') {
      throw new BusinessRuleError('Solo se pueden agregar miembros a una comunidad aprobada')
    }
    if (community.capacity && community.memberCount >= community.capacity) {
      throw new BusinessRuleError('Esta comunidad ya alcanzó su cupo máximo')
    }
    await this.memberRepo.add(communityId, userId)
  }
}

export class RemoveCommunityMember {
  constructor(private readonly memberRepo: ICommunityMemberRepository) {}

  async execute(communityId: string, userId: string): Promise<void> {
    await this.memberRepo.remove(communityId, userId)
  }
}
