import { Notification } from '../models/Notification.js';

let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export async function createAndEmitNotification({
  userId,
  type = 'system',
  title,
  titleTa = '',
  message,
  messageTa = '',
  priority = 'normal',
  actionUrl = '',
  metadata = {},
}) {
  const notification = await Notification.create({
    userId,
    type,
    title,
    titleTa,
    message,
    messageTa,
    priority,
    actionUrl,
    metadata,
  });

  if (ioInstance) {
    ioInstance.to(`user:${userId.toString()}`).emit('notification:new', notification);
  }

  return notification;
}

export function emitSocketEvent(room, event, payload) {
  if (ioInstance) {
    ioInstance.to(room).emit(event, payload);
  }
}

