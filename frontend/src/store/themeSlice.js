import { createSlice } from '@reduxjs/toolkit';

const getSystemTheme = () => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

const getInitialTheme = () => {
  const savedTheme = localStorage.getItem('theme');
  if (savedTheme) {
    return savedTheme;
  }
  return getSystemTheme();
};

const initialState = {
  mode: getInitialTheme(),
  systemPreference: getSystemTheme(),
};

const themeSlice = createSlice({
  name: 'theme',
  initialState,
  reducers: {
    toggleTheme: (state) => {
      state.mode = state.mode === 'light' ? 'dark' : 'light';
      localStorage.setItem('theme', state.mode);
    },
    setTheme: (state, action) => {
      state.mode = action.payload;
      localStorage.setItem('theme', state.mode);
    },
    setSystemPreference: (state, action) => {
      state.systemPreference = action.payload;
      // If no manual theme is set, follow system preference
      if (!localStorage.getItem('theme')) {
        state.mode = action.payload;
      }
    },
  },
});

export const { toggleTheme, setTheme, setSystemPreference } = themeSlice.actions;
export default themeSlice.reducer;