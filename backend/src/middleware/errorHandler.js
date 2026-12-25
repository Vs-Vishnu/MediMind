import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request payload.',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    const isSlotConflict =
      fields.includes('doctorId') &&
      fields.includes('appointmentDate') &&
      fields.includes('startTime');
    return res.status(409).json({
      success: false,
      code: isSlotConflict ? 'SLOT_ALREADY_BOOKED' : 'DUPLICATE_RESOURCE',
      message: isSlotConflict
        ? 'This appointment slot has already been booked. Please choose another time.'
        : `A record with that ${fields.join(', ') || 'value'} already exists.`,
    });
  }

  if (err?.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message: err.message,
    });
  }

  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';
  const message =
    statusCode === 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred.'
      : err.message || 'An unexpected error occurred.';

  return res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(err.details ? { details: err.details } : {}),
  });
}

