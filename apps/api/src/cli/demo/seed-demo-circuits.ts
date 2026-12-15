import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  CIRCUIT_ZONES,
  WEEKDAYS,
  normalizeWeekdays,
  toCode,
} from '../../modules/geo/domain/geo.js';
import { readJson } from '../seed-reference.js';

/**
 * Fichier des circuits de démo : agence, code (format de `POST /circuits`, ex. SOU-01), zone, jours
 * ISO, délégations par gouvernorat désignées par leur nom d'origine (`source_name`, décision n° 64).
 */
const DemoCircuitsSchema = z.object({
  source: z.string(),
  circuits: z.array(
    z.object({
      branch: z.string(),
      code: z.string().regex(/^[A-Z0-9-]{2,20}$/),
      name: z.string().min(2).max(120),
      zone: z.enum(CIRCUIT_ZONES),
      openDays: z.array(z.number().refine((d) => (WEEKDAYS as readonly number[]).includes(d))),
      delegations: z.record(z.string(), z.array(z.string())),
    }),
  ),
});
export type DemoCircuits = z.infer<typeof DemoCircuitsSchema>;

export function readDemoCircuits(file = 'demo/circuits.json'): DemoCircuits {
  return DemoCircuitsSchema.parse(readJson<unknown>(file));
}

/**
 * Données de DÉMONSTRATION, hors production : circuits des 8 agences et rattachement des délégations
 * (aucun circuit réel fourni, question n° 36). Idempotent : un circuit existant (même agence, même code)
 * n'est jamais modifié, et seule une délégation **sans circuit** est rattachée ; un choix fait depuis
 * l'écran Circuits n'est donc jamais déplacé (décision n° 65). Mêmes audits que l'API, marqués
 * `via: 'demo'`. Le cache du référentiel est à invalider par l'appelant.
 */
export async function seedDemoCircuits(
  prisma: PrismaClient,
  data: DemoCircuits = readDemoCircuits(),
): Promise<string[]> {
  let created = 0;
  let existing = 0;
  let attached = 0;
  const missingBranches = new Set<string>();
  const notFound: string[] = [];
  const taken: string[] = [];

  for (const circuit of data.circuits) {
    const branch = await prisma.branch.findFirst({
      where: { code: circuit.branch, deletedAt: null, archivedAt: null },
    });
    if (!branch) {
      missingBranches.add(circuit.branch);
      continue;
    }
    await prisma.$transaction(async (tx) => {
      let row = await tx.circuit.findFirst({
        where: { branchId: branch.id, code: circuit.code, deletedAt: null },
      });
      if (row) {
        existing++;
      } else {
        const openDays = normalizeWeekdays(circuit.openDays);
        row = await tx.circuit.create({
          data: {
            branchId: branch.id,
            code: circuit.code,
            name: circuit.name,
            zone: circuit.zone,
            openDays: { create: openDays.map((weekday) => ({ weekday })) },
          },
        });
        await tx.auditLog.create({
          data: {
            action: 'geo.circuit.created',
            targetType: 'circuit',
            targetId: row.id,
            after: {
              branchId: branch.id,
              code: circuit.code,
              name: circuit.name,
              zone: circuit.zone,
              openDays,
              via: 'demo',
            },
          },
        });
        created++;
      }

      const added: string[] = [];
      for (const [governorate, names] of Object.entries(circuit.delegations)) {
        for (const name of names) {
          const delegation = await tx.delegation.findFirst({
            where: {
              governorate: { code: toCode(governorate) },
              sourceName: name,
              archivedAt: null,
            },
            select: { id: true, defaultCircuitId: true },
          });
          if (!delegation) notFound.push(`${governorate} / ${name}`);
          else if (delegation.defaultCircuitId === null) added.push(delegation.id);
          else if (delegation.defaultCircuitId !== row.id) taken.push(`${governorate} / ${name}`);
        }
      }
      if (added.length === 0) return;
      await tx.delegation.updateMany({
        where: { id: { in: added }, defaultCircuitId: null },
        data: { defaultCircuitId: row.id, version: { increment: 1 } },
      });
      await tx.circuit.update({ where: { id: row.id }, data: { version: { increment: 1 } } });
      await tx.auditLog.create({
        data: {
          action: 'geo.circuit.delegations_changed',
          targetType: 'circuit',
          targetId: row.id,
          after: { added, via: 'demo' },
        },
      });
      attached += added.length;
    });
  }

  const report = [
    `circuits de démo : ${created} créés, ${existing} déjà présents, ${attached} délégations rattachées`,
  ];
  if (missingBranches.size > 0) {
    report.push(`agences introuvables (lancer pnpm db:seed) : ${[...missingBranches].join(', ')}`);
  }
  if (notFound.length > 0) report.push(`délégations introuvables : ${notFound.join(' ; ')}`);
  if (taken.length > 0) {
    report.push(`délégations laissées sur un autre circuit : ${taken.length}`);
  }
  return report;
}
