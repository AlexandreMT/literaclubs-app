import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../db/prisma.service';

// Implements the module's repository and query contracts (see prisma-adapter-mapping).
@Injectable()
export class CatalogPrisma {
  constructor(private readonly prisma: PrismaService) {}

  get client() {
    return this.prisma.client;
  }
}
