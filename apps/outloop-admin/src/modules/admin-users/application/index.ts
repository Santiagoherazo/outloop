import type { IAdminRepository, AdminUser } from '@outloop/domain'
import { ValidationError, BusinessRuleError } from '@outloop/domain'

export class ListAdmins {
  constructor(private readonly adminRepo: IAdminRepository) {}

  async execute(): Promise<AdminUser[]> {
    return this.adminRepo.listAdmins()
  }
}

export class SearchCandidateUsers {
  constructor(private readonly adminRepo: IAdminRepository) {}

  async execute(query: string) {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      throw new ValidationError('Escribe al menos 2 caracteres para buscar', 'query')
    }
    return this.adminRepo.searchUsers(trimmed)
  }
}

export class GrantAdmin {
  constructor(private readonly adminRepo: IAdminRepository) {}

  async execute(targetUserId: string, grantedByUserId: string): Promise<void> {
    const existing = await this.adminRepo.listAdmins()
    if (existing.some(a => a.userId === targetUserId)) {
      throw new BusinessRuleError('Esa persona ya es administrador')
    }
    await this.adminRepo.grantAdmin(targetUserId, grantedByUserId)
  }
}

export class RevokeAdmin {
  constructor(private readonly adminRepo: IAdminRepository) {}

  async execute(targetUserId: string): Promise<void> {
    const admins = await this.adminRepo.listAdmins()
    if (admins.length <= 1) {
      throw new BusinessRuleError('No puedes eliminar al último administrador de la plataforma')
    }
    await this.adminRepo.revokeAdmin(targetUserId)
  }
}
