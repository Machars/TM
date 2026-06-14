import { UIAbility, Want, AbilityConstant } from '@kit.AbilityKit';
import { window, AppStorage } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { PreferencesManager } from '../data/PreferencesManager';
import { AuthStore } from '../store/AuthStore';
import { BusinessError } from '@kit.BasicServicesKit';

const TAG = 'EntryAbility';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, TAG, 'Ability onCreate');
    // 初始化 AppStorage 默认值
    AppStorage.setOrCreate('apiBaseUrl', 'http://192.168.1.100:3001/api');
    // 初始化持久化存储 & 认证状态
    PreferencesManager.init(this.context).then(() => {
      hilog.info(0x0000, TAG, 'PreferencesManager initialized');
      return AuthStore.init();
    }).then(() => {
      hilog.info(0x0000, TAG, 'AuthStore initialized');
    }).catch((err: BusinessError) => {
      hilog.error(0x0000, TAG, `Init failed: ${err.message}`);
    });
  }

  onDestroy(): void {
    hilog.info(0x0000, TAG, 'Ability onDestroy');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    hilog.info(0x0000, TAG, 'Ability onWindowStageCreate');
    windowStage.loadContent('pages/LoginPage', (err) => {
      if (err.code) {
        hilog.error(0x0000, TAG, `Failed to load content: ${JSON.stringify(err)}`);
        return;
      }
      hilog.info(0x0000, TAG, 'Succeeded in loading content');
    });
  }

  onWindowStageDestroy(): void {
    hilog.info(0x0000, TAG, 'Ability onWindowStageDestroy');
  }

  onForeground(): void {
    hilog.info(0x0000, TAG, 'Ability onForeground');
  }

  onBackground(): void {
    hilog.info(0x0000, TAG, 'Ability onBackground');
  }
}
