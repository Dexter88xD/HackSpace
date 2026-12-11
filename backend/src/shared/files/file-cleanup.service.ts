import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FileManager } from './file-manager';

@Injectable()
export class FileCleanupService {
  private running = false;

  constructor(private readonly fileManager: FileManager) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async retryPendingDeletions(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.fileManager.processPendingDeletions();
    } finally {
      this.running = false;
    }
  }
}
