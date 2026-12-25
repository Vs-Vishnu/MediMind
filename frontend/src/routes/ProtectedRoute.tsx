import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: ('patient' | 'doctor' | 'admin' | 'hospital_admin' | 'ai_assistant')[];
  children: React.ReactNode;
}) {
  const { user, accessToken } = useSelector((s: RootState) => s.auth);

  if (!accessToken || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const home =
      user.role === 'admin'
        ? '/admin'
        : user.role === 'hospital_admin'
        ? '/hospital'
        : user.role === 'doctor'
        ? '/doctor'
        : '/patient';
    return <Navigate to={home} replace />;
  }

  return <>{children}</>;
}

