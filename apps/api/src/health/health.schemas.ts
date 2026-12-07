import { z } from 'zod';

export const DependencyStateSchema = z.enum(['up', 'down']);

export const DependencyReportSchema = z
  .object({
    status: z.enum(['ok', 'error']),
    dependencies: z.record(z.string(), DependencyStateSchema),
  })
  .meta({ description: 'État de chaque service, sans détail technique' });

export const LiveSchema = z.object({ status: z.literal('ok') });

export type DependencyReport = z.infer<typeof DependencyReportSchema>;
