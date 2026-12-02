import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { QueryLog } from './entities/query-log.entity';
import { config } from '../config/config.service';

const EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * Query history holds full SQL text, which can include data. Entries older
 * than QUERY_LOG_RETENTION_DAYS are deleted on start and every six hours.
 */
@Injectable()
export class QueryLogRetention implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueryLogRetention.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(QueryLog) private readonly logs: Repository<QueryLog>,
  ) {}

  onModuleInit() {
    const days = config.QUERY_LOG_RETENTION_DAYS;
    if (!days) return;
    const prune = () => {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      this.logs
        .delete({ createdAt: LessThan(cutoff) })
        .then((r) => {
          if (r.affected)
            this.logger.log(
              `Deleted ${r.affected} query log entries older than ${days} days`,
            );
        })
        .catch((e: Error) =>
          this.logger.warn(`Pruning query logs failed: ${e.message}`),
        );
    };
    prune();
    this.timer = setInterval(prune, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
