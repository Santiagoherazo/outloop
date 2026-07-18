import { describe, it, expect } from 'vitest'
import {
  DomainError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  ConflictError,
  BusinessRuleError,
} from '../index'

describe('DomainError', () => {
  it('sets message and code', () => {
    const err = new DomainError('algo salió mal', 'CUSTOM_CODE')
    expect(err.message).toBe('algo salió mal')
    expect(err.code).toBe('CUSTOM_CODE')
    expect(err.name).toBe('DomainError')
  })

  it('is a real Error instance', () => {
    const err = new DomainError('x', 'Y')
    expect(err).toBeInstanceOf(Error)
    expect(err.stack).toBeDefined()
  })
})

describe('NotFoundError', () => {
  it('builds a message from entity + id', () => {
    const err = new NotFoundError('Pin', 'abc-123')
    expect(err.message).toBe('Pin with id "abc-123" not found')
    expect(err.code).toBe('NOT_FOUND')
    expect(err.name).toBe('NotFoundError')
  })

  it('is an instance of DomainError and Error', () => {
    const err = new NotFoundError('User', '1')
    expect(err).toBeInstanceOf(DomainError)
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(NotFoundError)
  })

  it('is not confused with a sibling error type', () => {
    const err = new NotFoundError('User', '1')
    expect(err).not.toBeInstanceOf(ValidationError)
    expect(err).not.toBeInstanceOf(ConflictError)
  })
})

describe('UnauthorizedError', () => {
  it('builds a message from the action', () => {
    const err = new UnauthorizedError('ban user')
    expect(err.message).toBe('Unauthorized to perform action: ban user')
    expect(err.code).toBe('UNAUTHORIZED')
  })

  it('is an instance of DomainError', () => {
    expect(new UnauthorizedError('x')).toBeInstanceOf(DomainError)
  })
})

describe('ValidationError', () => {
  it('carries an optional field name', () => {
    const err = new ValidationError('El username es muy corto', 'username')
    expect(err.message).toBe('El username es muy corto')
    expect(err.field).toBe('username')
    expect(err.code).toBe('VALIDATION_ERROR')
  })

  it('allows omitting the field', () => {
    const err = new ValidationError('Formulario inválido')
    expect(err.field).toBeUndefined()
  })

  it('is an instance of DomainError', () => {
    expect(new ValidationError('x')).toBeInstanceOf(DomainError)
  })
})

describe('ConflictError', () => {
  it('sets message and code', () => {
    const err = new ConflictError('Ese username ya está en uso')
    expect(err.message).toBe('Ese username ya está en uso')
    expect(err.code).toBe('CONFLICT')
  })

  it('is an instance of DomainError', () => {
    expect(new ConflictError('x')).toBeInstanceOf(DomainError)
  })
})

describe('BusinessRuleError', () => {
  it('sets message and code', () => {
    const err = new BusinessRuleError('No puedes eliminar al último administrador')
    expect(err.message).toBe('No puedes eliminar al último administrador')
    expect(err.code).toBe('BUSINESS_RULE_VIOLATION')
  })

  it('is an instance of DomainError', () => {
    expect(new BusinessRuleError('x')).toBeInstanceOf(DomainError)
  })
})

describe('cross-type discrimination', () => {
  it('lets callers branch on error type with instanceof, like the application layer does', () => {
    const errors: DomainError[] = [
      new NotFoundError('Pin', '1'),
      new ValidationError('x', 'field'),
      new ConflictError('x'),
      new BusinessRuleError('x'),
      new UnauthorizedError('x'),
    ]

    const kinds = errors.map(e => {
      if (e instanceof NotFoundError) return 'not-found'
      if (e instanceof ValidationError) return 'validation'
      if (e instanceof ConflictError) return 'conflict'
      if (e instanceof BusinessRuleError) return 'business-rule'
      if (e instanceof UnauthorizedError) return 'unauthorized'
      return 'unknown'
    })

    expect(kinds).toEqual(['not-found', 'validation', 'conflict', 'business-rule', 'unauthorized'])
  })
})
