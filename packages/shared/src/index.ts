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

export interface CreateLandlord {
  name: string;
  email: string;
  postalAddress: string;
}

export interface Landlord extends CreateLandlord {
  id: number;
}
