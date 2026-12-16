import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/config.ts');
const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: isDev ? '' : '/incubator',
  // Exports page/index.html. With page.html, a page that has subpages would
  // share its name with their folder, and hosts disagree on which one to serve.
  trailingSlash: true,
};

export default withNextIntl(nextConfig);
