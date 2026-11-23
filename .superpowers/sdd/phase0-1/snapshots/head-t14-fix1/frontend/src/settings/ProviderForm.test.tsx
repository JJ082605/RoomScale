import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProviderForm from './ProviderForm'

function setup() {
  render(<ProviderForm onSaved={vi.fn()} onCancel={vi.fn()} />)
  return userEvent.setup()
}

afterEach(cleanup)

describe('ProviderForm', () => {
  it('prefills base url when type changes', async () => {
    const user = setup()
    await user.selectOptions(screen.getByLabelText('Type'), 'openrouter')
    expect(screen.getByLabelText('Base URL')).toHaveProperty('value', 'https://openrouter.ai/api/v1')
  })

  it('requires base url for openai_compatible', async () => {
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Local')
    await user.selectOptions(screen.getByLabelText('Type'), 'openai_compatible')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Base URL is required')).toBeTruthy()
  })

  it('hides key field for ollama by default', async () => {
    const user = setup()
    expect(screen.queryByLabelText('API key')).toBeNull()
    await user.click(screen.getByLabelText('Uses a key'))
    expect(screen.getByLabelText('API key')).toBeTruthy()
  })
})
