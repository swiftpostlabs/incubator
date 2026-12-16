/** The pages in menu order, and their paths. */
export const routes = {
  dashboard: '/gift-tracker',
  stats: '/gift-tracker/stats',
  history: '/gift-tracker/history',
  hallOfFame: '/gift-tracker/hall-of-fame',
  analytics: '/gift-tracker/analytics',
} as const;

export type RouteKey = keyof typeof routes;

export const routeKeys = Object.keys(routes) as RouteKey[];
