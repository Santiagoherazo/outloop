import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { cn } from '../cn'
import { Badge, Modal, Input } from '../index'

describe('cn', () => {
  it('joins plain class strings', () => {
    expect(cn('a', 'b')).toBe('a b')
  })

  it('drops falsy values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('resolves conflicting Tailwind classes, keeping the last one', () => {
    // tailwind-merge debe quedarse con la última utilidad en conflicto
    expect(cn('px-2', 'px-4')).toBe('px-4')
  })

  it('supports the conditional-object form', () => {
    expect(cn('base', { active: true, hidden: false })).toBe('base active')
  })
})

describe('Badge', () => {
  it('renders its children', () => {
    render(<Badge>Nuevo</Badge>)
    expect(screen.getByText('Nuevo')).toBeDefined()
  })

  it('applies the default variant classes', () => {
    render(<Badge>x</Badge>)
    expect(screen.getByText('x').className).toContain('bg-ink-800')
  })

  it('applies the success variant classes', () => {
    render(<Badge variant="success">x</Badge>)
    expect(screen.getByText('x').className).not.toContain('bg-ink-800')
  })

  it('uses smaller text for the sm size (default)', () => {
    render(<Badge>x</Badge>)
    expect(screen.getByText('x').className).toContain('text-[10px]')
  })

  it('uses larger text for the md size', () => {
    render(<Badge size="md">x</Badge>)
    expect(screen.getByText('x').className).toContain('text-xs')
  })
})

describe('Modal', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<Modal open={false} onClose={() => {}} title="x">contenido</Modal>)
    expect(container.firstChild).toBeNull()
  })

  it('renders its content when open', () => {
    render(<Modal open onClose={() => {}} title="Mi modal">contenido</Modal>)
    expect(screen.getByText('contenido')).toBeDefined()
    expect(screen.getByText('Mi modal')).toBeDefined()
  })

  it('omits the header entirely when no title is given', () => {
    render(<Modal open onClose={() => {}}>contenido</Modal>)
    expect(screen.queryByText('✕')).toBeNull()
  })

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn()
    render(<Modal open onClose={onClose} title="x">contenido</Modal>)
    fireEvent.click(screen.getByText('✕'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the backdrop is clicked', () => {
    const onClose = vi.fn()
    const { container } = render(<Modal open onClose={onClose} title="x">contenido</Modal>)
    const backdrop = container.querySelector('.bg-black\\/60')
    expect(backdrop).not.toBeNull()
    fireEvent.click(backdrop as Element)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Input', () => {
  it('derives the id from the label when no id is given', () => {
    render(<Input label="Nombre completo" />)
    const label = screen.getByText('Nombre completo')
    const input = label.nextElementSibling?.querySelector('input') ?? screen.getByLabelText('Nombre completo')
    expect(input.getAttribute('id')).toBe('nombre-completo')
  })

  it('uses an explicit id over the derived one', () => {
    render(<Input label="Nombre" id="custom-id" />)
    expect(screen.getByLabelText('Nombre').id).toBe('custom-id')
  })

  it('shows the error message when error is set', () => {
    render(<Input error="Campo requerido" />)
    expect(screen.getByText('Campo requerido')).toBeDefined()
  })

  it('hides the hint when there is also an error', () => {
    render(<Input error="Campo requerido" hint="Este es un hint" />)
    expect(screen.queryByText('Este es un hint')).toBeNull()
  })

  it('shows the hint when there is no error', () => {
    render(<Input hint="Este es un hint" />)
    expect(screen.getByText('Este es un hint')).toBeDefined()
  })
})
