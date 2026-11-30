import { resolve } from 'node:path';
import { ConfigModule } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { databaseEntities } from './database/entities';

ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: [resolve(__dirname, '../.env'), resolve(__dirname, '../../.env')],
});

const port = Number(process.env.DB_PORT || 5432);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('DB_PORT must be a valid TCP port');
}

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port,
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: databaseEntities,
  migrations: [resolve(__dirname, 'migrations/*{.ts,.js}')],
  synchronize: false,
});

export default dataSource;
