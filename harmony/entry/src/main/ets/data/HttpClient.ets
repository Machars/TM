import { http } from '@kit.NetworkKit';
import { AppStorageV2 as AppStorage } from '@kit.ArkUI';
import { promptAction } from '@kit.ArkUI';
import { PreferencesManager } from './PreferencesManager';
import { ApiResponse } from './Models';

const TIMEOUT = 10000;

/**
 * HTTP 客户端封装
 * - 自动注入 Bearer token
 * - 统一 JSON 解析与 code===0 校验
 * - 401 自动清除本地凭证并更新 AppStorage
 * - 网络错误 toast 提示
 */
export class HttpClient {
  static async get<T>(path: string, params?: Record<string, string | number | boolean>): Promise<ApiResponse<T>> {
    return HttpClient.request<T>('GET', path, undefined, params);
  }

  static async post<T>(path: string, body?: object): Promise<ApiResponse<T>> {
    return HttpClient.request<T>('POST', path, body);
  }

  static async put<T>(path: string, body?: object): Promise<ApiResponse<T>> {
    return HttpClient.request<T>('PUT', path, body);
  }

  static async delete<T>(path: string, body?: object): Promise<ApiResponse<T>> {
    return HttpClient.request<T>('DELETE', path, body);
  }

  private static async request<T>(
    method: string,
    path: string,
    body?: object,
    params?: Record<string, string | number | boolean>
  ): Promise<ApiResponse<T>> {
    const baseUrl: string = (AppStorage.get<string>('apiBaseUrl') as string) || '';
    let url = `${baseUrl}${path}`;

    // 拼接查询参数，过滤掉无效值
    if (params) {
      const parts: string[] = [];
      for (const key of Object.keys(params)) {
        const val = params[key];
        if (val !== undefined && val !== null && val !== '') {
          parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
        }
      }
      if (parts.length > 0) {
        url += '?' + parts.join('&');
      }
    }

    const token = await PreferencesManager.getToken();
    const httpRequest = http.createHttp();

    try {
      // request() 返回 Promise<http.HttpResponse>，不是 Promise<Promise<HttpResponse>>
      const requestOptions: http.HttpRequestOptions = {
        method: HttpClient.mapMethod(method),
        header: {
          'Content-Type': 'application/json'
        },
        connectTimeout: TIMEOUT,
        readTimeout: TIMEOUT
      };

      if (token) {
        requestOptions.header = {
          ...requestOptions.header,
          Authorization: `Bearer ${token}`
        };
      }

      if (body) {
        requestOptions.extraData = JSON.stringify(body);
      }

      const response: http.HttpResponse = await httpRequest.request(url, requestOptions);
      const resultStr = response.result as string;

      // 处理 401 — 清除凭证
      if (response.responseCode === 401) {
        await PreferencesManager.clearAll();
        AppStorage.setOrCreate('isLoggedIn', false);
        AppStorage.setOrCreate('authToken', '');
        promptAction.showToast({ message: '登录已过期，请重新登录' });
        throw new Error('登录已过期');
      }

      // 解析 JSON
      let json: ApiResponse<T>;
      try {
        json = JSON.parse(resultStr) as ApiResponse<T>;
      } catch {
        throw new Error('响应数据格式错误');
      }

      // 业务错误码处理
      if (json.code !== 0) {
        throw new Error(json.message || '请求失败');
      }

      return json;
    } catch (e) {
      const msg = (e as Error).message || '网络错误，请检查服务器连接';
      // 避免重复 toast（401 已在上面处理）
      if (msg !== '登录已过期') {
        promptAction.showToast({ message: msg, duration: 2000 });
      }
      throw e instanceof Error ? e : new Error(String(e));
    } finally {
      httpRequest.destroy();
    }
  }

  private static mapMethod(method: string): http.RequestMethod {
    switch (method) {
      case 'GET':
        return http.RequestMethod.GET;
      case 'POST':
        return http.RequestMethod.POST;
      case 'PUT':
        return http.RequestMethod.PUT;
      case 'DELETE':
        return http.RequestMethod.DELETE;
      default:
        return http.RequestMethod.GET;
    }
  }
}
