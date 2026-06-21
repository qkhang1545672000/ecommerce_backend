import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import { parseEnvOrigins } from './utils/parse-env-origins'; // Sửa lại đúng tên hàm parseEnvOrigin của bạn
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';

const getCorsAllowList = (config: ConfigService) => {
  return parseEnvOrigins(
    config.get<string>('CLIENT_URL'),
    config.get<string>('CORS_OTHER_URL'),
  );
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  // Cookie parser
  app.use(cookieParser());
  const config = app.get(ConfigService);
  const logger = app.get(Logger);

  // Cấu hình CORS
  const allowList = getCorsAllowList(config);
  app.enableCors({
    origin: (requestOrigin: string | undefined, callback) => {
      // Cho phép các request không có origin (như gọi bằng Postman, Mobile App, hoặc Server-to-Server)
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      if (allowList.includes(requestOrigin)) {
        callback(null, true);
        return;
      }

      logger.warn(
        `CORD: blocked request from origin : "${requestOrigin}" (not in allowList)`,
      );
      callback(null, false);
    },
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'X-Requested-With',
    ],
    credentials: true, // Bắt buộc viết thường để gửi kèm Cookie/Token từ Frontend
  });

  // Cấu hình Validation toàn cục
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Cấu hình API prefix và Versioning (Ví dụ: api/v1/users)
  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  const port = config.get<number>('PORT', 8080);
  // Khởi chạy server

  await app.listen(port);
  logger.log(`Application is running on port:${port}`);
}
bootstrap();
