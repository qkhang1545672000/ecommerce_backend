import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { Request, Response } from 'express';

import { PinoLogger } from 'nestjs-pino';
import { CORRELATION_ID_HEADER } from 'src/shared/constants/correlation-id.middleware';
import {
  buildApiErrorPayload,
  extracFromHttpExceptionBody,
  payloadFromUnknowException,
} from 'src/shared/helpers/api-error-response';

@Catch() // Bộ lọc này sẽ hứng TẤT CẢ các loại ngoại lệ (lỗi) xảy ra trong ứng dụng
@Injectable()
export class AllExceptionsFilter implements ExceptionFilter {
  // Khởi tạo và nhúng bộ ghi log PinoLogger vào filter
  constructor(private readonly logger: PinoLogger) {
    // Đặt tên định danh cho log là tên của class này (AllExceptionsFilter)
    this.logger.setContext(AllExceptionsFilter.name);
  }

  // Hàm catch chuẩn của NestJS, tự động kích hoạt khi có lỗi xảy ra
  catch(exception: unknown, host: ArgumentsHost) {
    // --- Phần 1: Đón nhận lỗi và lấy thông tin ngữ cảnh (Context) ---

    // Nếu lỗi không đến từ giao thức HTTP (ví dụ từ WebSocket, Microservice) thì dừng xử lý
    if (host.getType() !== 'http') return;

    // Chuyển đổi ngữ cảnh sang HTTP để lấy các đối tượng của Express
    const httpCtx = host.switchToHttp();
    const req = httpCtx.getRequest<Request>(); // Đối tượng chứa thông tin Request gửi lên
    const res = httpCtx.getResponse<Response>(); // Đối tượng dùng để phản hồi (Response) về Client

    // Gom các thông tin ngữ cảnh liên quan đến request bị lỗi
    const ctx = {
      // Lấy mã định danh request (Correlation ID) từ Header, nếu không có thì để chuỗi rỗng
      requestId: (req.headers[CORRELATION_ID_HEADER] as string) ?? '',
      path: req.url, // Đường dẫn API xảy ra lỗi
    };

    // --- Phần 2: Xử lý các lỗi đã biết trước (HttpException) ---
    // Ví dụ: Lỗi 400 (Sai dữ liệu), 404 (Không tìm thấy), 429 (Quá nhiều request)...
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus(); // Lấy mã HTTP Status tương ứng của lỗi
      const rawErrorResponse = exception.getResponse(); // Lấy nội dung phản hồi lỗi thô từ NestJS

      // Nhánh 2.1: Nếu nội dung lỗi thô trả về là một chuỗi chữ (string) đơn thuần
      if (typeof rawErrorResponse === 'string') {
        res
          .status(statusCode)
          .json(
            buildApiErrorPayload(statusCode, rawErrorResponse, undefined, ctx),
          );
      }

      // Nhánh 2.2: Nếu nội dung lỗi thô trả về là một Object
      // Sử dụng hàm helper để tách lấy nội dung tin nhắn lỗi (message) và loại lỗi (error)
      const { message, error } = extracFromHttpExceptionBody(
        rawErrorResponse as Record<string, unknown>,
        exception.message,
      );

      // Trả về dữ liệu lỗi đã được đóng gói theo cấu trúc chuẩn của API
      res
        .status(statusCode)
        .json(buildApiErrorPayload(statusCode, message, error, ctx));
      return;
      // todo: build error payload
    }

    // --- Phần 3: Xử lý các lỗi không xác định (Unknown Exception) ---
    // Ví dụ: Lỗi sập kết nối Database, lỗi logic code khiến hệ thống bị sập (Lỗi 500)...

    // Ghi lại log lỗi chi tiết kèm hiện trường (Stack Trace) vào hệ thống log để lập trình viên kiểm tra
    this.logger.error({
      msg: 'unhandled.exception',
      requestId: ctx.requestId,
      path: ctx.path,
      // Nếu exception là object Error thì lấy thuộc tính .message, ngược lại ghi là 'Unknow exception'
      error:
        exception instanceof Error ? exception.message : 'Unknow exception',
      // Ghi lại Stack Trace (vị trí dòng code cụ thể bị lỗi) nếu có
      stack: exception instanceof Error ? exception.stack : undefined,
    });

    // Sử dụng hàm helper để tự động tạo ra payload lỗi hệ thống mặc định cho Client
    const payload = payloadFromUnknowException(exception, ctx);

    // Gửi phản hồi JSON lỗi hệ thống về cho Client
    res.status(payload.statusCode).json(payload);
    return;
  }
}
