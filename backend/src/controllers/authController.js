import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { User, Patient, Doctor } from '../models/index.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { sha256 } from '../utils/crypto.js';
import { recordAudit } from '../services/auditService.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  accessibilitySchema,
} from '../validators/schemas.js';

async function issueAuthTokens(user) {
  const accessToken = signAccessToken(user);
  const { tokenId, token: refreshToken } = signRefreshToken(user);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const userDoc = await User.findById(user._id).select('+refreshTokens');
  const activeTokens = (userDoc.refreshTokens || []).filter(
    (t) => t.expiresAt > new Date()
  );
  activeTokens.push({
    tokenId,
    tokenHash: sha256(refreshToken),
    expiresAt,
  });

  userDoc.refreshTokens = activeTokens.slice(-5);
  userDoc.lastLoginAt = new Date();
  await userDoc.save();

  return { accessToken, refreshToken };
}

export const register = asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    throw new AppError('Email is already registered.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await User.create({
    email: data.email.toLowerCase(),
    passwordHash,
    role: data.role,
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone || '',
    preferredLanguage: data.preferredLanguage || 'en',
  });

  if (data.role === 'patient') {
    await Patient.create({ userId: user._id });
  } else if (data.role === 'doctor') {
    await Doctor.create({
      userId: user._id,
      specialization: data.specialization || 'General Medicine',
      registrationNumber:
        data.registrationNumber || `PENDING-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      experienceYears: data.experienceYears || 1,
      consultationFee: data.consultationFee || 500,
      hospitalId: data.hospitalId || undefined,
      departmentId: data.departmentId || undefined,
      verificationStatus: 'pending',
    });
  }

  const tokens = await issueAuthTokens(user);
  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_REGISTERED',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
    statusCode: 201,
  });

  res.status(201).json({
    success: true,
    data: {
      user,
      ...tokens,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await recordAudit({
      actorRole: 'anonymous',
      action: 'LOGIN_FAILED',
      resourceType: 'User',
      ipAddress: req.ip,
      statusCode: 401,
      details: { email: email.toLowerCase() },
    });
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('This account has been deactivated.', 403, 'ACCOUNT_INACTIVE');
  }

  const tokens = await issueAuthTokens(user);
  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_LOGGED_IN',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
    statusCode: 200,
  });

  const cleanUser = await User.findById(user._id);
  res.json({
    success: true,
    data: {
      user: cleanUser,
      ...tokens,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = refreshSchema.parse(req.body);
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user || !user.isActive) {
    throw new AppError('User account not found.', 401, 'UNAUTHORIZED');
  }

  const incomingHash = sha256(refreshToken);
  const matchingToken = (user.refreshTokens || []).find(
    (t) => t.tokenId === payload.jti && t.tokenHash === incomingHash && t.expiresAt > new Date()
  );

  if (!matchingToken) {
    // Possible token reuse: revoke all stored refresh tokens for safety
    user.refreshTokens = [];
    await user.save();
    throw new AppError('Refresh token revoked or reused. Please log in again.', 401, 'TOKEN_REUSE_DETECTED');
  }

  // Rotate: remove used token and issue fresh pair
  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenId !== payload.jti);
  await user.save();

  const tokens = await issueAuthTokens(user);
  res.json({ success: true, data: tokens });
});

export const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (req.user && refreshToken) {
    const incomingHash = sha256(refreshToken);
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { refreshTokens: { tokenHash: incomingHash } } }
    );
  }
  res.json({ success: true, message: 'Logged out successfully.' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+resetPasswordTokenHash +resetPasswordExpiresAt'
  );

  let devResetToken;
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    user.resetPasswordTokenHash = sha256(rawToken);
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    if (process.env.NODE_ENV !== 'production') {
      devResetToken = rawToken;
    }
  }

  res.json({
    success: true,
    message: 'If an account matches that email, password reset instructions have been prepared.',
    ...(devResetToken ? { devResetToken } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = resetPasswordSchema.parse(req.body);
  const tokenHash = sha256(token);

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+passwordHash +refreshTokens +resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new AppError('Reset token is invalid or expired.', 400, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.refreshTokens = [];
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpiresAt = undefined;
  await user.save();

  res.json({ success: true, message: 'Password updated successfully.' });
});

export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

export const updatePreferences = asyncHandler(async (req, res) => {
  const parsed = accessibilitySchema.parse(req.body);
  if (parsed.preferredLanguage) {
    req.user.preferredLanguage = parsed.preferredLanguage;
  }
  if (parsed.accessibilityPrefs) {
    req.user.accessibilityPrefs = {
      ...req.user.accessibilityPrefs?.toObject?.(),
      ...parsed.accessibilityPrefs,
    };
  }
  await req.user.save();
  res.json({ success: true, data: { user: req.user } });
});

