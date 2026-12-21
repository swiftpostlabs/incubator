/** What newcomers see first: what this is, and how to start. */
export const landingPath = '/gift-tracker';

/** Opens a card shared in a link; not in the menu. */
export const sharePath = '/gift-tracker/share';

/** The pages in menu order, and their paths. */
export const routes = {
  dashboard: '/gift-tracker/dashboard',
  received: '/gift-tracker/received',
  stats: '/gift-tracker/stats',
  history: '/gift-tracker/history',
  hallOfFame: '/gift-tracker/hall-of-fame',
  analytics: '/gift-tracker/analytics',
  items: '/gift-tracker/items',
} as const;

export type RouteKey = keyof typeof routes;

export const routeKeys = Object.keys(routes) as RouteKey[];

/** Pages that show one year, so the year belongs in their address. */
export const yearPaths: string[] = [
  routes.dashboard,
  routes.received,
  routes.stats,
  routes.items,
];
