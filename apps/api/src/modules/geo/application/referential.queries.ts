import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../core/errors/domain-error.js';
import type { BranchDto, DelegationDto } from '../api/geo.schemas.js';
import { GeoRepository, toBranchDto } from '../infrastructure/geo.repository.js';
import { GeoCache } from './geo-cache.js';

/** Lectures du référentiel, ouvertes à tout utilisateur connecté (DAT §8 « Lecture : connecté »). */
@Injectable()
export class ReferentialQueries {
  constructor(
    @Inject(GeoRepository) private readonly repository: GeoRepository,
    @Inject(GeoCache) private readonly cache: GeoCache,
  ) {}

  governorates() {
    return this.cache.getOrLoad('governorates', () => this.repository.listGovernorates());
  }

  async delegations(governorateCode: string): Promise<DelegationDto[]> {
    const delegations = await this.cache.getOrLoad(`delegations:${governorateCode}`, () =>
      this.repository.listDelegations(governorateCode),
    );
    if (!delegations) throw Errors.notFound();
    return delegations;
  }

  searchDelegations(query: string, governorateCode?: string): Promise<DelegationDto[]> {
    return this.repository.searchDelegations(query, governorateCode);
  }

  branches(): Promise<BranchDto[]> {
    return this.cache.getOrLoad('branches', async () =>
      (await this.repository.listBranches(false)).map(toBranchDto),
    );
  }

  async branch(id: string): Promise<BranchDto> {
    const row = await this.repository.findBranch(id);
    if (!row) throw Errors.notFound();
    return toBranchDto(row);
  }
}
