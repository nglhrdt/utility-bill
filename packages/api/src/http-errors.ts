import type { ApiError } from "@utility-bill/shared";
import { errors as joseErrors } from "jose";

export function error(code: string, message: string): ApiError {
  return { error: { code, message } };
}

export function isInvalidToken(cause: unknown): boolean {
  return cause instanceof joseErrors.JWTClaimValidationFailed
    || cause instanceof joseErrors.JWTExpired
    || cause instanceof joseErrors.JWTInvalid
    || cause instanceof joseErrors.JWSInvalid
    || cause instanceof joseErrors.JWSSignatureVerificationFailed
    || cause instanceof joseErrors.JWKSNoMatchingKey
    || cause instanceof joseErrors.JOSEAlgNotAllowed
    || cause instanceof joseErrors.JOSENotSupported
    || (cause instanceof Error && cause.message === "Token is missing subject");
}
