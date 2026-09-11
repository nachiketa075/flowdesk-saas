import type { RoleName } from "./auth";

export interface BusinessUser {
  id: string;
  email: string;
  full_name: string;
  role: RoleName;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface CreatedUser extends BusinessUser {
  temporary_password: string;
}
