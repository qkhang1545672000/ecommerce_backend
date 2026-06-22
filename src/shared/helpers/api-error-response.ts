import { HttpStatus } from '@nestjs/common';

// Kiểu dữ liệu (Type) định dạng lỗi sẽ trả về cho Client
export type ApiErrorPayload = {
  success: false;
  statusCode: number;
  message: string;
  error?: string;
  requestId: string;
  timestamps: string;
  path: string;
};

// Kiểu dữ liệu chứa thông tin ngữ cảnh của request bị lỗi
export type ApiErrorContext = {
  requestId: string;
  path: string;
};

// Hàm đóng gói các thông số thành Object lỗi chuẩn ApiErrorPayload
export function buildApiErrorPayload(
  statusCode: number,
  messenge: string | string[],
  error: string | undefined,
  ctx: ApiErrorContext,
): ApiErrorPayload {
  return {
    success: false,
    statusCode: statusCode,
    message: formatClientErrorMessage(messenge), // Định dạng lại tin nhắn lỗi
    requestId: ctx.requestId,
    timestamps: new Date().toDateString(),
    path: ctx.path,
    error: error ?? '',
  };
}

// Kiểu dữ liệu mô phỏng cấu trúc lỗi mặc định của NestJS
type NestHttpErrorBody = {
  message?: string | string[];
  error?: string;
  statusCode?: number;
};

// Hàm bóc tách lấy 'message' và 'error' từ Object lỗi thô của NestJS
export function extracFromHttpExceptionBody(
  body: Record<string, unknown> | NestHttpErrorBody,
  fallbackMessage: string,
) {
  const b = body as NestHttpErrorBody;
  // Nếu có message gốc thì lấy, không thì dùng tin nhắn dự phòng (fallbackMessage)
  const message = b.message !== undefined ? b.message : fallbackMessage;
  const error =
    typeof b.error === 'string' && b.error !== '' ? b.error : undefined;
  return { message, error };
}

// Hàm gom các chuỗi lỗi (nếu là mảng) thành một câu duy nhất cách nhau bằng khoảng trắng
const formatClientErrorMessage = (message: string | string[]) => {
  if (Array.isArray(message)) {
    return message
      .map((m) => String(m).trim())
      .filter(Boolean)
      .join(' ');
  }
  return String(message);
};

// Hàm tạo nhanh payload lỗi 500 (Hệ thống) khi gặp lỗi không xác định
export function payloadFromUnknowException(
  exception: unknown,
  ctx: ApiErrorContext,
): ApiErrorPayload {
  const prod = process.env.NODE_ENV === 'production';

  // Nếu lỗi thuộc class Error (lỗi code, sập DB...)
  if (exception instanceof Error) {
    return buildApiErrorPayload(
      HttpStatus.INTERNAL_SERVER_ERROR,
      prod ? 'Internal server error' : exception.message, // Lên Production thì giấu lỗi chi tiết
      'Internal Server Error',
      ctx,
    );
  }

  // Các trường hợp lỗi không xác định khác
  return buildApiErrorPayload(
    HttpStatus.INTERNAL_SERVER_ERROR,
    'Internal server error',
    'Internal Server Error',
    ctx,
  );
}
