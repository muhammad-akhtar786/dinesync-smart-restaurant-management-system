import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Delete,
  Query,
  Res,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import type { Response } from 'express';
import { TableService } from './table.service';
import { CreateTableDto } from './dto/create-table.dto';
import { UpdateTableDto } from './dto/update-table.dto';

import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { PermissionGuard } from '../admin-auth/guards/permission.guard';
import { RequirePermission } from '../admin-auth/decorators/require-permission.decorator';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';

@Controller('/api/admin/tables')
@UseGuards(AdminGuard, PermissionGuard)
export class TableController {
  constructor(private readonly tableService: TableService) {}

  private getRestaurantId(user: AuthUser): string {
    if (!user.restaurantId) {
      throw new ForbiddenException('Restaurant-scoped access is required');
    }
    return user.restaurantId;
  }

  @Post()
  @RequirePermission('table:manage')
  create(@Body() dto: CreateTableDto, @CurrentUser() user: AuthUser) {
    return this.tableService.create(dto, this.getRestaurantId(user));
  }

  @Get()
  @RequirePermission('table:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: 'active' | 'inactive',
    @Query('location') location?: string,
    @Query('sortBy') sortBy?: 'tableNumber' | 'capacity' | 'createdAt',
  ) {
    return this.tableService.findAll(
      { status, location, sortBy },
      this.getRestaurantId(user),
    );
  }

  @Get(':id')
  @RequirePermission('table:read')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tableService.findOne(id, this.getRestaurantId(user));
  }

  @Put(':id')
  @RequirePermission('table:manage')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTableDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tableService.update(
      id,
      dto,
      this.getRestaurantId(user),
    );
  }

  @Patch(':id/status')
  @RequirePermission('table:manage')
  changeStatus(
    @Param('id') id: string,
    @Body('status') status: 'active' | 'inactive',
    @CurrentUser() user: AuthUser,
  ) {
    return this.tableService.changeStatus(
      id,
      status,
      this.getRestaurantId(user),
    );
  }

  @Delete(':id')
  @RequirePermission('table:manage')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tableService.remove(id, this.getRestaurantId(user));
  }

  @Post(':id/qr/generate')
  @RequirePermission('table:manage')
  async generateQrCode(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tableService.generateQrCode(id, this.getRestaurantId(user));
  }

  @Post(':id/qr/regenerate')
  @RequirePermission('table:manage')
  async regenerateQrCode(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tableService.regenerateQrCode(
      id,
      this.getRestaurantId(user),
    );
  }

  @Get(':id/qr/data-url')
  @RequirePermission('table:read')
  async getQrCodeDataUrl(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tableService.getQrCodeDataUrl(
      id,
      this.getRestaurantId(user),
    );
  }

  @Get(':id/qr/download')
  @RequirePermission('table:read')
  async downloadQrCode(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Query('format') format: 'png' | 'pdf' = 'png',
    @Res() res: Response,
  ) {
    const restaurantId = this.getRestaurantId(user);
    const table = await this.tableService.findOne(id, restaurantId);

    if (format === 'pdf') {
      const pdfBuffer = await this.tableService.downloadQrCodePdf(
        id,
        restaurantId,
      );
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="table-${table.tableNumber}-qr.pdf"`,
        'Content-Length': pdfBuffer.length,
      });
      res.send(pdfBuffer);
    } else {
      const pngBuffer = await this.tableService.downloadQrCodePng(
        id,
        restaurantId,
      );
      res.set({
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="table-${table.tableNumber}-qr.png"`,
        'Content-Length': pngBuffer.length,
      });
      res.send(pngBuffer);
    }
  }

  @Get('qr/download-all')
  @RequirePermission('table:read')
  async downloadAllQrCodes(
    @CurrentUser() user: AuthUser,
    @Query('format') format: 'pdf' | 'zip' = 'pdf',
    @Res() res: Response,
  ) {
    if (format === 'zip') {
      const zipStream = await this.tableService.downloadAllQrCodesZip(
        this.getRestaurantId(user),
      );
      res.set({
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="all-tables-qr-codes.zip"',
      });
      zipStream.pipe(res);
    } else {
      const pdfBuffer = await this.tableService.downloadAllQrCodes(
        this.getRestaurantId(user),
      );
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="all-tables-qr-codes.pdf"',
        'Content-Length': pdfBuffer.length,
      });
      res.send(pdfBuffer);
    }
  }

  @Post('qr/regenerate-all')
  @RequirePermission('table:manage')
  async regenerateAllQrCodes(@CurrentUser() user: AuthUser) {
    return this.tableService.regenerateAllQrCodes(
      this.getRestaurantId(user),
    );
  }
}


