import { createTheme } from '@swiftpost/elysium/themes/createTheme';
import { staticThemeOptions } from '@swiftpost/elysium/themes/gamut/static';

/**
 * Colours the gift tracker uses beyond the MUI palette. They stay out of the
 * palette because typing extra palette keys would change the theme type of
 * every page on the site.
 */
export const giftColors = {
  inputBg: '#0b1120',
  idea: '#a855f7',
  shared: '#ec4899',
  individual: '#3b82f6',
  likelihood: '#06b6d4',
  // A filled field's tint darkens grey text below 4.5:1, so its labels are a
  // step brighter than secondary text: idle, and focused.
  fieldLabel: '#cbd5e1',
  fieldLabelFocused: '#a5b4fc',
} as const;

/**
 * The site's Elysium theme, made dark for this page. With CSS variables on,
 * `sx` tokens such as `'primary.main'` become `var(--gift-palette-primary-main)`.
 * The variables go on `:root`, so dialogs and menus that render outside the
 * page still get them; the prefix keeps them apart from the site's own.
 */
export const createGiftTheme = (fontFamily: string) =>
  createTheme({
    ...staticThemeOptions,
    cssVariables: { cssVarPrefix: 'gift' },
    palette: {
      mode: 'dark',
      primary: { main: '#6366f1', light: '#818cf8' },
      success: { main: '#10b981' },
      // The light shade is the one used as text: 4.8:1 on a card's red tint.
      error: { main: '#ef4444', light: '#f87171' },
      warning: { main: '#f59e0b' },
      info: { main: '#38bdf8' },
      background: { default: '#0f172a', paper: '#1e293b' },
      text: { primary: '#f8fafc', secondary: '#94a3b8' },
      divider: '#334155',
    },
    shape: { borderRadius: 8 },
    components: {
      ...staticThemeOptions.components,
      // Filled fields: a tinted area with a line under it reads lighter than
      // a full outline on every field, and still shows plainly where to type.
      MuiTextField: { defaultProps: { variant: 'filled' } },
      // Dark mode lightens a dialog with a white overlay by elevation; on it,
      // grey labels and hints fell below 4.5:1. Dialogs use the cards' paper.
      MuiDialog: { styleOverrides: { paper: { backgroundImage: 'none' } } },
      // Labels sit on a field's tint; see giftColors.fieldLabel.
      MuiFormLabel: {
        styleOverrides: {
          root: ({ theme }) => ({
            color: giftColors.fieldLabel,
            '&.Mui-focused': { color: giftColors.fieldLabelFocused },
            // After focus, so a field in error stays red while typed in.
            '&.Mui-error': { color: theme.vars.palette.error.light },
          }),
        },
      },
      // The main indigo, under 3:1 on a field, gives way to the lighter one.
      MuiFilledInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            '&::after': { borderBottomColor: theme.vars.palette.primary.light },
          }),
        },
      },
      // Sentence case, as every other button on the page.
      MuiButton: { styleOverrides: { root: { textTransform: 'none' } } },
    },
    // The font itself, not its CSS variable: dialogs and menus render outside
    // the page's element, where the variable is not set.
    typography: { fontFamily },
  });
