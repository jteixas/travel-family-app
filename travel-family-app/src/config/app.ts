export const appName = 'Viagens da Família'

export interface SupabaseSyncConfig {
  url: string
  anonKey: string
}

export function getSupabaseSyncConfig(): SupabaseSyncConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

  if (!url && !anonKey) return null
  if (!url || !anonKey) {
    throw new Error(
      'Configuração Supabase incompleta: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
    )
  }

  return { url, anonKey }
}
