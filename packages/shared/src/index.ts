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
}
