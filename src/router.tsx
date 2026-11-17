import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
// [SESSION-EXPIRY · Ahasanul]
import { onUnauthorized } from "@/features/session/unauthorized";

export const getRouter = () => {
  // [SESSION-EXPIRY · Ahasanul] A refused login token renews it, or signs out.
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: (error) => onUnauthorized(queryClient, error) }),
    mutationCache: new MutationCache({ onError: (error) => onUnauthorized(queryClient, error) }),
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
