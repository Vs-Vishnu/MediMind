import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env.js';

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

export function signRefreshToken(user, tokenId = crypto.randomUUID()) {
  return {
    tokenId,
    token: jwt.sign(
      {
        sub: user._id.toString(),
        jti: tokenId,
        type: 'refresh',
      },
      env.jwtRefreshSecret,
      { expiresIn: env.jwtRefreshExpiresIn }
    ),
  };
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwtRefreshSecret);
}

