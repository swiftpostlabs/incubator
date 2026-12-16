const spacing = (factor: number) => `${0.5 * factor}rem`;

const breakpoints = {
  values: {
    xs: 340,
    sm: 600,
    md: 900,
    lg: 1200,
    xl: 1536,
  },
} as const;

/** The default MUI colors, spelled out for code that has no theme at hand. */
const palette = {
  primary: { main: '#1976d2', light: '#42a5f5', dark: '#1565c0' },
  secondary: { main: '#9c27b0', light: '#ba68c8', dark: '#7b1fa2' },
  error: { main: '#d32f2f', light: '#ef5350', dark: '#c62828' },
  warning: { main: '#ed6c02', light: '#ff9800', dark: '#e65100' },
  info: { main: '#0288d1', light: '#03a9f4', dark: '#01579b' },
  success: { main: '#2e7d32', light: '#4caf50', dark: '#1b5e20' },
} as const;

export const staticThemeOptions = {
  spacing,
  palette,
  breakpoints,
  components: {
    MuiUseMediaQuery: {
      defaultProps: {
        noSsr: true,
      },
    },
  },
  typography: {
    fontFamily: 'var(--font-roboto)',
  },
} as const;
