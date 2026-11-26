import { useCallback, useEffect, useState } from 'react';
import { get } from './api';
export function useFetch<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(!!path);
  const load = useCallback(() => { if (!path) return; setLoading(true); setError(''); get<T>(path).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, [path]);
  useEffect(load, [load, ...deps]);
  return { data, error, loading, reload: load, setData };
}
