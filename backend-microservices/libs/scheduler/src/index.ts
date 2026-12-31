import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private connection: IORedis | null = null;
  private queues = new Map<string, Queue>();
  private workers: Worker[] = [];

  onModuleInit() {
    this.connection = new IORedis({
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT || 6379),
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
  }

  async onModuleDestroy() {
    await Promise.all(this.workers.map((w) => w.close()));
    await Promise.all([...this.queues.values()].map((q) => q.close()));
    await this.connection?.quit();
  }

  getQueue(name: string): Queue {
    if (!this.connection) {
      this.onModuleInit();
    }
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: this.connection as any });
      this.queues.set(name, queue);
    }
    return queue;
  }

  registerWorker(name: string, processor: (job: Job) => Promise<void>, concurrency = 1): Worker {
    if (!this.connection) {
      this.onModuleInit();
    }
    const worker = new Worker(name, processor, { concurrency, connection: this.connection as any });
    this.workers.push(worker);
    return worker;
  }
}

@Global()
@Module({
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class SchedulerModule {}
