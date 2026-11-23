export type Units = 'cm' | 'in'

export interface AppSettings {
  units: Units
}

export type ProviderType =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'openrouter'
  | 'openai_compatible'

export const PROVIDER_TYPES: ProviderType[] = [
  'ollama',
  'openai',
  'anthropic',
  'google',
  'openrouter',
  'openai_compatible',
]

export const DEFAULT_BASE_URLS: Record<ProviderType, string | null> = {
  ollama: 'http://localhost:11434',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai',
  openrouter: 'https://openrouter.ai/api/v1',
  openai_compatible: null,
}

export interface ProviderProfile {
  id: string
  name: string
  type: ProviderType
  base_url: string
  has_api_key: boolean
}

export interface ModelInfo {
  id: string
  vision: boolean | null
}

export interface TestResult {
  ok: boolean
  models: ModelInfo[]
  error: string | null
}

export interface ProfileResult {
  profile: ProviderProfile
  warning: string | null
}
