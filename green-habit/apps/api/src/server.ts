import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './common/logger';
import { configureSocketSecurity } from './common/security/socketAuth';

const app = createApp();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: { origin: env.CORS_ORIGIN.split(','), credentials: true },
});

configureSocketSecurity(io);

server.listen(env.PORT, () => {
  logger.info({ port: env.PORT, prefix: env.API_PREFIX }, 'Green Habit National API running');
});
