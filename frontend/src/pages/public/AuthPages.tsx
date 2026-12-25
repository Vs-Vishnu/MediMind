import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { HeartPulse } from 'lucide-react';
import { api } from '../../services/api';
import { setCredentials } from '../../store/authSlice';
import { pushToast, setLanguage } from '../../store/uiSlice';
import { InputField, PrimaryButton, SecondaryButton, SelectDropdown } from '../../components/ui/Primitives';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const submitLogin = async (loginEmail: string, loginPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: loginEmail,
        password: loginPassword,
      });
      const { user, accessToken, refreshToken } = res.data.data;
      dispatch(setCredentials({ user, accessToken, refreshToken }));
      if (user.preferredLanguage) dispatch(setLanguage(user.preferredLanguage));
      dispatch(pushToast({ type: 'success', message: `Welcome back, ${user.firstName}!` }));
      navigate(
        user.role === 'admin'
          ? '/admin'
          : user.role === 'hospital_admin'
          ? '/hospital'
          : user.role === 'doctor'
          ? '/doctor'
          : '/patient'
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Login failed. Please check your credentials.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2 text-2xl font-extrabold">
            <HeartPulse className="h-7 w-7" style={{ color: 'var(--brand-primary)' }} />
            <span>MediMind AI</span>
          </Link>
          <h1 className="text-xl font-bold">Sign in to your care portal</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <InputField
            label="Password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />

          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <PrimaryButton type="submit" size="lg" loading={loading} className="w-full">
            Sign In
          </PrimaryButton>
        </form>

        <div className="flex items-center justify-between text-sm">
          <Link to="/forgot-password" className="font-semibold hover:underline" style={{ color: 'var(--brand-primary)' }}>
            Forgot password?
          </Link>
          <Link to="/register" className="font-semibold hover:underline" style={{ color: 'var(--brand-primary)' }}>
            Create account
          </Link>
        </div>

        <div className="border-t pt-4 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Synthetic Demo Accounts (Password: MediMind@123)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <SecondaryButton type="button" onClick={() => submitLogin('patient@medimind.ai', 'MediMind@123')}>
              Patient
            </SecondaryButton>
            <SecondaryButton type="button" onClick={() => submitLogin('dr.karthik@medimind.ai', 'MediMind@123')}>
              Doctor
            </SecondaryButton>
            <SecondaryButton type="button" onClick={() => submitLogin('hospital@medimind.ai', 'MediMind@123')}>
              Hospital
            </SecondaryButton>
            <SecondaryButton type="button" onClick={() => submitLogin('admin@medimind.ai', 'MediMind@123')}>
              Admin
            </SecondaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    role: 'patient',
    preferredLanguage: 'en',
    specialization: 'General Medicine',
    registrationNumber: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/register', form);
      const { user, accessToken, refreshToken } = res.data.data;
      dispatch(setCredentials({ user, accessToken, refreshToken }));
      dispatch(pushToast({ type: 'success', message: 'Account created successfully!' }));
      navigate(user.role === 'doctor' ? '/doctor' : '/patient');
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Registration failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-lg p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1">
          <Link to="/" className="inline-flex items-center gap-2 text-2xl font-extrabold">
            <HeartPulse className="h-7 w-7" style={{ color: 'var(--brand-primary)' }} />
            <span>MediMind AI</span>
          </Link>
          <h1 className="text-xl font-bold">Create your MediMind account</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="First Name"
              required
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
            <InputField
              label="Last Name"
              required
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>

          <InputField
            label="Email Address"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <InputField
            label="Phone Number"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <InputField
            label="Password"
            type="password"
            required
            hint="Minimum 8 characters"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectDropdown
              label="Account Role"
              value={form.role}
              onChange={(v) => setForm({ ...form, role: v })}
              options={[
                { value: 'patient', label: 'Patient' },
                { value: 'doctor', label: 'Doctor (Requires Verification)' },
              ]}
            />
            <SelectDropdown
              label="Preferred Language"
              value={form.preferredLanguage}
              onChange={(v) => setForm({ ...form, preferredLanguage: v })}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ta', label: 'தமிழ் (Tamil)' },
              ]}
            />
          </div>

          {form.role === 'doctor' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                label="Specialization"
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              />
              <InputField
                label="Medical Council Reg. No."
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <PrimaryButton type="submit" size="lg" loading={loading} className="w-full">
            Create Account
          </PrimaryButton>
        </form>

        <p className="text-center text-sm">
          Already registered?{' '}
          <Link to="/login" className="font-semibold hover:underline" style={{ color: 'var(--brand-primary)' }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [message, setMessage] = useState('');

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/auth/forgot-password', { email });
    if (res.data.devResetToken) {
      setToken(res.data.devResetToken);
    }
    setMessage(res.data.message);
    setStep('reset');
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/auth/reset-password', { token, newPassword });
    setMessage(res.data.message);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-md p-6 sm:p-8 space-y-5">
        <h1 className="text-xl font-bold">Reset your password</h1>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <InputField label="Registered Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <PrimaryButton type="submit" className="w-full">Send Reset Instructions</PrimaryButton>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="space-y-4">
            <InputField label="Reset Token" required value={token} onChange={(e) => setToken(e.target.value)} />
            <InputField label="New Password" type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <PrimaryButton type="submit" className="w-full">Update Password</PrimaryButton>
          </form>
        )}
        {message && <p className="text-sm font-medium text-emerald-700">{message}</p>}
        <Link to="/login" className="block text-center text-sm font-semibold hover:underline" style={{ color: 'var(--brand-primary)' }}>
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

