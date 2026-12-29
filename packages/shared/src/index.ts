export interface AuthenticatedUser {
  sub: string;
  name: string;
  email: string | null;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export interface ApiHealth {
  status: "ok";
}

export interface ClientConfig {
  oidcIssuer: string;
  oidcClientId: string;
  oidcRedirectUri?: string;
  oidcPostLogoutRedirectUri?: string;
}

export interface CreateUser {
  name: string;
  email: string;
  postalAddress: string;
}

export interface UserListEntry {
  id: number | null;
  name: string;
  email: string | null;
  postalAddress: string | null;
  isSelf: boolean;
}

export interface UpdatePostalAddress {
  postalAddress: string;
}

export interface CreateAsset {
  type: "house" | "apartment";
  postalAddress: string;
  landlordId: number | null;
  tenantId: number | null;
}

export interface Asset extends CreateAsset {
  id: number;
  landlordName: string;
  tenantName: string;
  feeChanges: MonthlyFeeChange[];
}

export interface BillSubPosition {
  category: string;
  amountCents: number;
}

export interface BillPosition extends BillSubPosition {
  nonAllocable?: boolean;
  subPositions?: BillSubPosition[];
}

export interface MonthlyFeeChange {
  year: number;
  month: number;
  amountCents: number;
}

export interface SaveUtilityBill {
  positions: BillPosition[];
}

export interface PaperlessDocument {
  id: number;
  title: string;
  created: string;
  url: string;
}

export interface PaperlessUpload {
  taskId: string;
}

export interface UtilityBill extends SaveUtilityBill {
  assetId: number;
  year: number;
  allocableCents: number;
  nonAllocableCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
}
