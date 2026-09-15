export type RoleName = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

export interface CurrentUser {
  id: string;
  business_id: string;
  business_name: string;
  business_currency: string;
  email: string;
  full_name: string;
  role: RoleName;
  permissions: string[];
  must_change_password: boolean;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: CurrentUser;
}
