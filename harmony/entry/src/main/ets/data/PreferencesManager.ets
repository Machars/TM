import { preferences } from '@kit.ArkData';
import { Context } from '@kit.AbilityKit';
import { UserInfo } from './Models';

const STORE_NAME = 'tm_family_store';

export class PreferencesManager {
  private static prefs: preferences.Preferences | null = null;

  /**
   * 初始化 Preferences 存储实例（必须在 EntryAbility.onCreate 中调用）
   */
  static async init(context: Context): Promise<void> {
    if (PreferencesManager.prefs !== null) {
      return;
    }
    PreferencesManager.prefs = await preferences.getPreferences(context, STORE_NAME);
  }

  // ========== Token ==========

  static async saveToken(token: string): Promise<void> {
    await PreferencesManager.prefs?.put('token', token);
    await PreferencesManager.prefs?.flush();
  }

  static async getToken(): Promise<string> {
    const val = await PreferencesManager.prefs?.get('token', '');
    return (val as string) || '';
  }

  // ========== 用户信息 ==========

  static async saveUserInfo(user: UserInfo): Promise<void> {
    await PreferencesManager.prefs?.put('userInfo', JSON.stringify(user));
    await PreferencesManager.prefs?.flush();
  }

  static async getUserInfo(): Promise<UserInfo | null> {
    const val = await PreferencesManager.prefs?.get('userInfo', '');
    const str = val as string;
    if (!str) {
      return null;
    }
    try {
      return JSON.parse(str) as UserInfo;
    } catch {
      return null;
    }
  }

  // ========== 清除所有 ==========

  static async clearAll(): Promise<void> {
    await PreferencesManager.prefs?.put('token', '');
    await PreferencesManager.prefs?.put('userInfo', '');
    await PreferencesManager.prefs?.flush();
  }
}
