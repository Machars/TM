import { AppStorage } from '@kit.ArkUI';
import { promptAction } from '@kit.ArkUI';
import { router } from '@kit.ArkUI';
import { AuthApi } from '../data/AuthApi';
import { PreferencesManager } from '../data/PreferencesManager';
import { LoginRequest, RegisterRequest, UserInfo } from '../data/Models';

/**
 * 认证状态管理 — 通过 AppStorage 实现全局响应式
 *
 * 组件使用方式：
 *   @StorageLink('isLoggedIn') isLoggedIn: boolean = false;
 *   @StorageLink('currentUser') currentUser: UserInfo | null = null;
 *   @StorageLink('authToken') token: string = '';
 */
export class AuthStore {
  /**
   * 初始化认证状态 — 从 Preferences 恢复持久化数据到 AppStorage
   * 必须在 EntryAbility.onCreate 中 PreferencesManager.init() 之后调用
   */
  static async init(): Promise<void> {
    const token = await PreferencesManager.getToken();
    const user = await PreferencesManager.getUserInfo();
    if (token && user) {
      AppStorage.setOrCreate('authToken', token);
      AppStorage.setOrCreate('currentUser', user);
      AppStorage.setOrCreate('isLoggedIn', true);
    } else {
      AppStorage.setOrCreate('authToken', '');
      AppStorage.setOrCreate('currentUser', null);
      AppStorage.setOrCreate('isLoggedIn', false);
    }
  }

  /** 登录 */
  static async login(data: LoginRequest): Promise<boolean> {
    try {
      const res = await AuthApi.login(data);
      const token = res.data.token;
      const user = res.data.user;

      // 持久化
      await PreferencesManager.saveToken(token);
      await PreferencesManager.saveUserInfo(user);

      // 更新 AppStorage
      AppStorage.set('authToken', token);
      AppStorage.set('currentUser', user);
      AppStorage.set('isLoggedIn', true);

      promptAction.showToast({ message: '登录成功' });
      return true;
    } catch (e) {
      promptAction.showToast({ message: (e as Error).message || '登录失败' });
      return false;
    }
  }

  /** 注册 */
  static async register(data: RegisterRequest): Promise<boolean> {
    try {
      const res = await AuthApi.register(data);
      const token = res.data.token;
      const user = res.data.user;

      // 持久化
      await PreferencesManager.saveToken(token);
      await PreferencesManager.saveUserInfo(user);

      // 更新 AppStorage
      AppStorage.set('authToken', token);
      AppStorage.set('currentUser', user);
      AppStorage.set('isLoggedIn', true);

      promptAction.showToast({ message: '注册成功' });
      return true;
    } catch (e) {
      promptAction.showToast({ message: (e as Error).message || '注册失败' });
      return false;
    }
  }

  /** 退出登录 */
  static async logout(): Promise<void> {
    await PreferencesManager.clearAll();
    AppStorage.set('authToken', '');
    AppStorage.set('currentUser', null);
    AppStorage.set('isLoggedIn', false);
    // 替换到登录页
    router.replaceUrl({ url: 'pages/LoginPage' });
  }

  /** 获取当前用户信息（getMe） */
  static async fetchUserInfo(): Promise<void> {
    try {
      const res = await AuthApi.getMe();
      const user = res.data.user;
      await PreferencesManager.saveUserInfo(user);
      AppStorage.set('currentUser', user);
    } catch {
      // token 可能已失效，静默登出
      await AuthStore.logout();
    }
  }

  /** 快捷访问器 */
  static get isLoggedIn(): boolean {
    return (AppStorage.get<boolean>('isLoggedIn') as boolean) || false;
  }

  static get token(): string {
    return (AppStorage.get<string>('authToken') as string) || '';
  }

  static get currentUser(): UserInfo | null {
    return (AppStorage.get<UserInfo | null>('currentUser')) || null;
  }
}
