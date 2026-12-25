import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Language } from '../features/i18n/translations';

export type ThemeMode = 'light' | 'dark' | 'high-contrast';
export type TextScale = 'normal' | 'large' | 'xlarge';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

interface UIState {
  theme: ThemeMode;
  textScale: TextScale;
  language: Language;
  reducedMotion: boolean;
  toasts: ToastItem[];
}

const initialState: UIState = {
  theme: (localStorage.getItem('medimind_theme') as ThemeMode) || 'light',
  textScale: (localStorage.getItem('medimind_text_scale') as TextScale) || 'normal',
  language: (localStorage.getItem('medimind_lang') as Language) || 'en',
  reducedMotion: localStorage.getItem('medimind_reduced_motion') === 'true',
  toasts: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setTheme(state, action: PayloadAction<ThemeMode>) {
      state.theme = action.payload;
      localStorage.setItem('medimind_theme', action.payload);
      document.documentElement.setAttribute('data-theme', action.payload);
    },
    setTextScale(state, action: PayloadAction<TextScale>) {
      state.textScale = action.payload;
      localStorage.setItem('medimind_text_scale', action.payload);
      document.documentElement.setAttribute('data-text-scale', action.payload);
    },
    setLanguage(state, action: PayloadAction<Language>) {
      state.language = action.payload;
      localStorage.setItem('medimind_lang', action.payload);
    },
    setReducedMotion(state, action: PayloadAction<boolean>) {
      state.reducedMotion = action.payload;
      localStorage.setItem('medimind_reduced_motion', String(action.payload));
      document.documentElement.setAttribute('data-reduced-motion', String(action.payload));
    },
    pushToast(state, action: PayloadAction<Omit<ToastItem, 'id'>>) {
      state.toasts.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...action.payload,
      });
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
});

export const {
  setTheme,
  setTextScale,
  setLanguage,
  setReducedMotion,
  pushToast,
  dismissToast,
} = uiSlice.actions;
export default uiSlice.reducer;

