import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { db } from '../../config/db';
import { AuthContext } from '../middleware/auth';
import { logger } from '../logger';

export function configureSocketSecurity(io: Server) {
  io.use((socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7)
        : null);

    if (!token) return next(new Error('UNAUTHORIZED'));

    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthContext;
      socket.data.auth = decoded;
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.auth?.userId;
    logger.debug({ userId, socketId: socket.id }, 'Authenticated socket connected');

    socket.on('challenge:join', async (challengeId: string, ack?: (res: unknown) => void) => {
      try {
        const result = await db.query(
          `SELECT 1 FROM challenge_members WHERE challenge_id = $1 AND user_id = $2`,
          [challengeId, userId]
        );
        if (result.rowCount === 0) {
          return ack?.({ success: false, error: 'Not a member of this challenge' });
        }
        socket.join(`challenge:${challengeId}`);
        ack?.({ success: true, room: `challenge:${challengeId}` });
      } catch {
        ack?.({ success: false, error: 'Failed to join challenge room' });
      }
    });

    socket.on('challenge:message', ({ challengeId, text }: { challengeId: string; text: string }) => {
      const room = `challenge:${challengeId}`;
      if (!socket.rooms.has(room) || !text?.trim()) return;
      io.to(room).emit('challenge:message', {
        challengeId,
        userId,
        text: text.trim().slice(0, 500),
        timestamp: new Date().toISOString(),
      });
    });
  });
}
