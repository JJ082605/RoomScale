import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ConfirmHost, confirmAction } from './confirm'

afterEach(() => cleanup())

describe('confirmAction', () => {
  it('resolves true when the user confirms', async () => {
    render(<ConfirmHost />)
    let result: Promise<boolean>
    act(() => { result = confirmAction('Delete it?', 'Delete') })
    expect(screen.getByRole('alertdialog').textContent).toContain('Delete it?')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await expect(result!).resolves.toBe(true)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('resolves false on Cancel and on Escape', async () => {
    render(<ConfirmHost />)
    let a: Promise<boolean>
    act(() => { a = confirmAction('One?') })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await expect(a!).resolves.toBe(false)

    let b: Promise<boolean>
    act(() => { b = confirmAction('Two?') })
    fireEvent.keyDown(window, { key: 'Escape' })
    await expect(b!).resolves.toBe(false)
  })

  it('focuses Cancel so Enter does not trigger a destructive action by default', () => {
    render(<ConfirmHost />)
    act(() => { void confirmAction('Sure?', 'Delete') })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  })
})
