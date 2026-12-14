import { Inject, Injectable, Logger } from '@nestjs/common';
import { ScheduledTask } from '../jobs/scheduled-task.decorator.js';
import { FilesService } from './files.service.js';

/** Ménage des fichiers du worker (décision n° 89) ; déclaré dans `WorkerModule` seulement. */
@Injectable()
export class FilesMaintenance {
  private readonly logger = new Logger(FilesMaintenance.name);

  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  @ScheduledTask({ id: 'platform.files.purge_unclaimed', pattern: '30 3 * * *' })
  async purgeUnclaimed(): Promise<void> {
    const count = await this.files.purgeUnclaimed();
    if (count > 0) this.logger.log(`Fichiers jamais rattachés retirés : ${count}`);
  }
}
