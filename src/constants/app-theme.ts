export const darkPalette = {
  background: '#0B100D', surface: '#131A16', surfaceRaised: '#1A241E',
  border: '#2A382F', text: '#F3F7F3', muted: '#A0ADA4', accent: '#A8F06A',
  accentDark: '#23351C', danger: '#FF8278', white: '#FFFFFF',
};

export type AppPalette = typeof darkPalette;
export type AppThemeMode = 'dark' | 'light';

// Warm off-white surfaces and a deeper FitFlow green keep the light theme calm and legible.
export const lightPalette: AppPalette = {
  background: '#F2F5EF', surface: '#FCFDF9', surfaceRaised: '#E8EFE5',
  border: '#D1DDD0', text: '#1B2A20', muted: '#526558', accent: '#386B25',
  accentDark: '#DCEBD4', danger: '#B94740', white: '#FFFFFF',
};
