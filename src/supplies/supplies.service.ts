import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import type { SupplyDto, UpdateSupplyDto } from './supply.dto';

function fields(dto: SupplyDto) {
  return {
    title: dto.title.trim(),
    description: dto.description.trim().replace(/\r\n?/g, '\n'),
    status: dto.status,
    photos: dto.photos.map(({ src, alt }) => ({ src, alt: alt.trim() })),
  };
}

@Injectable()
export class SuppliesService {
  constructor(private readonly prisma: PrismaService) {}

  published() {
    return this.prisma.supply.findMany({
      where: { status: 'published' },
      select: { id: true, title: true, description: true, photos: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  admin() {
    return this.prisma.supply.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  create(dto: SupplyDto) {
    return this.prisma.supply.create({ data: fields(dto) });
  }

  async update(id: string, dto: UpdateSupplyDto) {
    try {
      return await this.prisma.supply.update({
        where: { id, updatedAt: new Date(dto.updatedAt) },
        data: fields(dto),
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025') {
        throw new ConflictException(
          'Поставка уже изменилась. Откройте свежую версию перед сохранением.',
        );
      }
      throw error;
    }
  }
}
