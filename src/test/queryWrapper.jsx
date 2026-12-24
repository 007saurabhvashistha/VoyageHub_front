import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** A fresh QueryClient per test, with retries off so failures surface immediately. */
export function createQueryWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  function QueryWrapper({ children }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return { client, wrapper: QueryWrapper };
}
