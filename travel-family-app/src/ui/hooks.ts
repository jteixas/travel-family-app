import { useEffect, useRef, useState } from 'react'
import { repository } from '../storage/repository.ts'
import { syncEngine, type SyncStatus } from '../storage/sync.ts'

export function useLocalQuery<T>(
  key: string,
  loader: () => Promise<T>,
  initialValue: T,
): T {
  const [value, setValue] = useState(initialValue)
  const loaderRef = useRef(loader)

  useEffect(() => {
    loaderRef.current = loader
  }, [loader])

  useEffect(() => {
    return repository.observe(() => loaderRef.current(), setValue)
  }, [key])

  return value
}

export function useSyncStatus() {
  const [status, setStatus] = useState<SyncStatus>({ state: 'local', message: 'Modo local' })

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe(setStatus)
    const stop = syncEngine.start()
    return () => {
      unsubscribe()
      stop()
    }
  }, [])

  return status
}
