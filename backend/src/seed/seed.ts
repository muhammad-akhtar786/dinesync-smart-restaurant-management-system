import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { SeedService } from './seed.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const seedService = app.get(SeedService);
    await seedService.seedAll();
  } finally {
    await app.close();
  }
}

bootstrap().catch((error) => {
  console.error('❌ Database seed failed:', error);
  process.exit(1);
});
