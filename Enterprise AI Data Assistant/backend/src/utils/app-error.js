export class AppError extends Error {
  constructor(status, publicMessage, code, options) {
    super(publicMessage, options);
    this.name = 'AppError';
    this.status = status;
    this.publicMessage = publicMessage;
    this.code = code;
  }
}
