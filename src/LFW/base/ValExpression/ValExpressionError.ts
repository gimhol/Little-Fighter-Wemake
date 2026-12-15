export class ValExpressionError extends Error {
  constructor(message: string, readonly index: number) {
    super(message);
  }
}
