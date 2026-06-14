import { HttpClient } from './HttpClient';
import { ApiResponse, LoginRequest, RegisterRequest, ChangePasswordRequest, UpdateProfileRequest, LoginData, UserInfo } from './Models';

type PermissionsItem = {
  code: string;
};

type MeResponse = {
  user: UserInfo;
  permissions: PermissionsItem[];
  homePath: string;
};

/**
 * 认证接口层 — 与服务端 client/src/api/auth.js 契约一致
 */
export class AuthApi {
  /** POST /auth/login */
  static login(data: LoginRequest): Promise<ApiResponse<LoginData>> {
    return HttpClient.post<LoginData>('/auth/login', data);
  }

  /** POST /auth/register */
  static register(data: RegisterRequest): Promise<ApiResponse<LoginData>> {
    return HttpClient.post<LoginData>('/auth/register', data);
  }

  /** GET /auth/me */
  static getMe(): Promise<ApiResponse<MeResponse>> {
    return HttpClient.get<MeResponse>('/auth/me');
  }

  /** PUT /auth/password */
  static changePassword(data: ChangePasswordRequest): Promise<ApiResponse<null>> {
    return HttpClient.put<null>('/auth/password', data);
  }

  /** PUT /auth/profile */
  static updateProfile(data: UpdateProfileRequest): Promise<ApiResponse<UserInfo>> {
    return HttpClient.put<UserInfo>('/auth/profile', data);
  }
}
