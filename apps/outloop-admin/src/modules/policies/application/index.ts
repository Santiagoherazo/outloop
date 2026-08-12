import type { IPolicyRepository, LegalPolicy, LegalPolicySection } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

export class ListPolicies {
  constructor(private readonly policyRepo: IPolicyRepository) {}

  async execute(): Promise<LegalPolicy[]> {
    return this.policyRepo.findAll()
  }
}

function validateSections(sections: LegalPolicySection[]): void {
  if (!Array.isArray(sections)) {
    throw new ValidationError('Las secciones deben ser una lista', 'sections')
  }
  for (const section of sections) {
    if (!section.title?.trim()) {
      throw new ValidationError('Cada sección necesita un título', 'sections')
    }
    if (!Array.isArray(section.body)) {
      throw new ValidationError(`La sección "${section.title}" necesita un cuerpo en forma de lista`, 'sections')
    }
  }
}

export class UpdatePolicy {
  constructor(private readonly policyRepo: IPolicyRepository) {}

  async execute(
    slug: string,
    updates: { title: string; disclaimer: string | null; sections: LegalPolicySection[] }
  ): Promise<void> {
    const policies = await this.policyRepo.findAll()
    const existing = policies.find(p => p.slug === slug)
    if (!existing) throw new NotFoundError('LegalPolicy', slug)

    if (!updates.title?.trim()) {
      throw new ValidationError('El título de la política no puede estar vacío', 'title')
    }
    validateSections(updates.sections)

    await this.policyRepo.upsertPolicy(slug, updates)
  }
}
