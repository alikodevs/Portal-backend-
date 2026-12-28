import { connectWithRetry } from './connect';

describe('database startup', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('retries the startup error Prisma reports without a code', async () => {
    const connect = jest.fn()
      .mockRejectedValueOnce(new Error('FATAL: the database system is starting up'))
      .mockResolvedValue(undefined);
    const ready = connectWithRetry({ $connect: connect });
    await jest.advanceTimersByTimeAsync(1999);
    expect(connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await ready;
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('propagates bad credentials immediately', async () => {
    const error = Object.assign(new Error('Authentication failed'), { errorCode: 'P1000' });
    const connect = jest.fn().mockRejectedValue(error);
    await expect(connectWithRetry({ $connect: connect })).rejects.toBe(error);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('stops retrying an unreachable database and preserves the error', async () => {
    const error = Object.assign(new Error('Unreachable'), { errorCode: 'P1001' });
    const connect = jest.fn().mockRejectedValue(error);
    const failed = expect(connectWithRetry({ $connect: connect })).rejects.toBe(error);
    await jest.advanceTimersByTimeAsync(30000);
    await failed;
    expect(connect).toHaveBeenCalledTimes(16);
  });
});
