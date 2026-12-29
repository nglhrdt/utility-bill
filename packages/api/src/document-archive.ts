import type { PaperlessDocument, PaperlessUpload } from "@utility-bill/shared";

export interface ArchiveUpload {
  tag: string;
  title: string;
  filename: string;
  created: string;
  content: Uint8Array;
}

export interface DocumentArchive {
  /** `userToken` is the caller's verified access token; documents are accessed as that user. */
  upload(userToken: string, document: ArchiveUpload): Promise<PaperlessUpload>;
  list(userToken: string, tag: string): Promise<PaperlessDocument[]>;
}

export class ArchiveError extends Error {
  constructor(readonly reason: "not-configured" | "denied" | "unavailable", options?: ErrorOptions) {
    super(`Document archive ${reason}`, options);
  }
}
