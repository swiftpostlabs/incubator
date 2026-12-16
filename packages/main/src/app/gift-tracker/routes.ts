/** The pages in menu order, and their paths. */
export const routes = {
  dashboard: '/gift-tracker',
  received: '/gift-tracker/received',
  stats: '/gift-tracker/stats',
  history: '/gift-tracker/history',
  hallOfFame: '/gift-tracker/hall-of-fame',
  analytics: '/gift-tracker/analytics',
} as const;

export type RouteKey = keyof typeof routes;

export const routeKeys = Object.keys(routes) as RouteKey[];
