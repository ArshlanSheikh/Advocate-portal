import { useCallback, useEffect, useState } from "react";

export const useFetch = (fetcher, deps = [], { initialData = null, immediate = true } = {}) => {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(immediate);
  const [error, setError] = useState(null);

  const execute = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetcher(signal);
      if (!signal?.aborted) setData(result);
      return result;
    } catch (err) {
      if (!err?.isAborted && !signal?.aborted) {
        setError(err.message || "Failed to load data");
      }
      return null;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!immediate) return;
    const controller = new AbortController();
    execute(controller.signal);
    return () => controller.abort();
  }, [execute, immediate]);

  return { data, setData, loading, error, refetch: () => execute(new AbortController().signal) };
};
