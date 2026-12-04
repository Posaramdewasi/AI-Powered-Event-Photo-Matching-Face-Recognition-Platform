export class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess(res, data, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
  });
}

export function sendError(res, statusCode, code, message, details = null) {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err?.name === "MulterError") {
    return sendError(res, 400, "FILE_UPLOAD_ERROR", err.message);
  }

  console.error("[UnhandledError]", err);
  return sendError(
    res,
    err?.statusCode || 500,
    err?.code || "INTERNAL_SERVER_ERROR",
    err?.message || "An unexpected error occurred."
  );
}

