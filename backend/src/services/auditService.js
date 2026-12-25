import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({
  actorId = null,
  actorRole = 'system',
  action,
  resourceType,
  resourceId = '',
  ipAddress = '',
  userAgent = '',
  statusCode = 200,
  details = {},
}) {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      ipAddress,
      userAgent,
      statusCode,
      details,
    });
  } catch {
    // Audit failure should never crash clinical request path in dev; log to stderr
    console.error('[AuditLog] Failed to persist audit entry:', action);
  }
}

export function auditRequest(action, resourceType) {
  return (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode < 500) {
        recordAudit({
          actorId: req.user?._id || null,
          actorRole: req.user?.role || 'anonymous',
          action,
          resourceType,
          resourceId: req.params?.id || '',
          ipAddress: req.ip || '',
          userAgent: req.get('user-agent') || '',
          statusCode: res.statusCode,
        });
      }
    });
    next();
  };
}

