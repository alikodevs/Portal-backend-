import { Logger } from '@nestjs/common';

const logger = new Logger('Database');
const MAX_ATTEMPTS = 16;

function isStartingUp(error: unknown) {
  if (!(error instanceof Error)) return false;
  const { errorCode, code } = error as Error & { errorCode?: string; code?: string };
  return ['P1001', 'P1002', '57P03'].includes(errorCode ?? code ?? '')
    || /the database system is starting up/i.test(error.message);
}

// Docker's restart policy can start the app before Postgres finishes recovery.
export async function connectWithRetry(client: { $connect(): Promise<void> }) {
  for (let attempt = 1; ; attempt++) {
    try {
      await client.$connect();
      return;
    } catch (error) {
      if (!isStartingUp(error) || attempt >= MAX_ATTEMPTS) throw error;
      if (attempt === 1) logger.warn('Waiting for PostgreSQL to accept connections');
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
