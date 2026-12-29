import type { Response } from "express";
import { error } from "../http-errors.js";
import type { StatementFailure } from "../statement-service.js";

export function sendStatementFailure(res: Response, result: StatementFailure): void {
  if (result.failure === "not-found") {
    res.status(404).json(error("NOT_FOUND", "Bill not found"));
    return;
  }
  res.status(422).json(error("MISSING_ADDRESS", `Add a postal address for ${result.names.join(" and ")} under Users first.`));
}
