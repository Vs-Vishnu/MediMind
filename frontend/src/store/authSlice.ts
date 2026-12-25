import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface AuthUser {
  _id: string;
  email: string;
  role: 'patient' | 'doctor' | 'admin' | 'hospital_admin' | 'ai_assistant';
  hospitalId?: string | null;
  firstName: string;
  lastName: string;
  phone?: string;
  preferredLanguage: 'en' | 'ta';
  accessibilityPrefs?: {
    theme: 'light' | 'dark' | 'high-contrast';
    fontSize: 'normal' | 'large' | 'xlarge';
    reducedMotion: boolean;
    voiceEnabled: boolean;
    screenReaderHints: boolean;
  };
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
}

const storedUser = localStorage.getItem('medimind_user');
const initialState: AuthState = {
  user: storedUser ? JSON.parse(storedUser) : null,
  accessToken: localStorage.getItem('medimind_access_token'),
  refreshToken: localStorage.getItem('medimind_refresh_token'),
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user: AuthUser; accessToken: string; refreshToken: string }>
    ) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      localStorage.setItem('medimind_user', JSON.stringify(action.payload.user));
      localStorage.setItem('medimind_access_token', action.payload.accessToken);
      localStorage.setItem('medimind_refresh_token', action.payload.refreshToken);
    },
    setAccessToken(state, action: PayloadAction<{ accessToken: string; refreshToken: string }>) {
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      localStorage.setItem('medimind_access_token', action.payload.accessToken);
      localStorage.setItem('medimind_refresh_token', action.payload.refreshToken);
    },
    updateUser(state, action: PayloadAction<AuthUser>) {
      state.user = action.payload;
      localStorage.setItem('medimind_user', JSON.stringify(action.payload));
    },
    clearAuth(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      localStorage.removeItem('medimind_user');
      localStorage.removeItem('medimind_access_token');
      localStorage.removeItem('medimind_refresh_token');
    },
  },
});

export const { setCredentials, setAccessToken, updateUser, clearAuth } = authSlice.actions;
export default authSlice.reducer;

