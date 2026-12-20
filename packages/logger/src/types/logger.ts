export interface Logger {
  info(code: number, message: string): void
  warn(code: number, message: string): void
  error(code: number, message: string): void
}
