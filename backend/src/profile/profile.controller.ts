import {
  Controller,
  Get,
  Put,
  Post,
  UseGuards,
  Req,
  Body,
  UploadedFile,
  UseInterceptors,
  Res,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { ProfileService } from './profile.service';
import { CustomerJwtAuthGuard } from '../customer-auth/guards/customer-jwt-auth.guard';
import { ChangePasswordDto } from './dto/change-password.dto';

@Controller('profile')
@UseGuards(CustomerJwtAuthGuard)
export class ProfileController {
  constructor(private profileService: ProfileService) {}

  @Get()
  async getProfile(@Req() req: Request & { user: { sub: string } }) {
    return this.profileService.getProfile(req.user.sub);
  }

  @Put()
  async updateProfile(
    @Req() req: Request & { user: { sub: string } },
    @Body() updateData: Record<string, unknown>,
  ) {
    return this.profileService.updateProfile(req.user.sub, updateData);
  }

  @Post('picture')
  @UseInterceptors(FileInterceptor('file'))
  async uploadProfilePicture(
    @Req() req: Request & { user: { sub: string } },
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.profileService.uploadProfilePicture(req.user.sub, file.buffer);
  }

  @Get('picture')
  async getProfilePicture(
    @Req() req: Request & { user: { sub: string } },
    @Res() res: Response,
  ) {
    const picture = await this.profileService.getProfilePicture(req.user.sub);
    res.setHeader(
      'Cache-Control',
      'no-cache, no-store, must-revalidate, max-age=0',
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('ETag', `"${Date.now()}"`);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Content-Length', Buffer.byteLength(picture));
    res.send(picture);
  }

  @Put('password')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async updatePassword(
    @Req() req: Request & { user: { sub: string } },
    @Body() dto: ChangePasswordDto,
  ) {
    return this.profileService.updatePassword(
      req.user.sub,
      dto.currentPassword,
      dto.newPassword,
    );
  }
}


