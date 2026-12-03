export interface AuthenticatedUser {
  id: number;
  email: string;
  jti: string;
  exp: number;
}
