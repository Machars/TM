import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { ThemeColors } from '../data/Constants';
import { clipboard } from '@kit.ArkUI';

@Entry
@Component
struct InvitePage {
  @State familyId: number = 0;
  @State generating: boolean = false;
  @State inviteCode: string = '';
  @State inviteMeta: Record<string, Object> = {};
  @State copied: boolean = false;

  // 设置
  @State maxUses: number = 10;
  @State expiresInDays: number = 7;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
  }

  get inviteUrl(): string {
    if (!this.inviteCode) return '';
    return `TM家族://invite/${this.inviteCode}`;
  }

  async handleGenerate(): Promise<void> {
    this.generating = true;
    try {
      const res = await FamilyApi.createInvite(this.familyId, {
        maxUses: this.maxUses || 0,
        expiresInDays: this.expiresInDays || 0
      });
      this.inviteCode = res.data?.code || '';
      this.inviteMeta = (res.data || {}) as Record<string, Object>;
      promptAction.showToast({ message: '邀请链接已生成' });
    } catch { /* handled */ }
    this.generating = false;
  }

  copyLink(): void {
    try {
      let pasteData = clipboard.createData(clipboard.MIMETYPE_TEXT_PLAIN, this.inviteUrl);
      let systemPasteboard = clipboard.getSystemPasteboard();
      systemPasteboard.setData(pasteData, () => {
        this.copied = true;
        setTimeout(() => { this.copied = false; }, 2000);
      });
    } catch {
      promptAction.showToast({ message: '复制失败，请手动复制' });
    }
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24).height(24).fillColor(Color.White)
          .onClick(() => { router.back(); })
        Text('🔗 邀请成员')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ left: 12 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      Column() {
        if (this.inviteCode) {
          // 邀请已生成
          Column() {
            Text('邀请链接已生成')
              .fontSize(18).fontWeight(FontWeight.Bold).fontColor(ThemeColors.success)
              .margin({ bottom: 16 })

            // 链接显示
            Row() {
              Text(this.inviteUrl)
                .fontSize(13).fontColor('#303133').layoutWeight(1).maxLines(2)
              Button(this.copied ? '已复制' : '📋 复制')
                .fontSize(13).height(36)
                .backgroundColor(this.copied ? '#67C23A' : ThemeColors.primary)
                .fontColor(Color.White).borderRadius(8).margin({ left: 10 })
                .onClick(() => { this.copyLink(); })
            }
            .width('100%').padding(12).backgroundColor('#F5F7FA').borderRadius(8)
            .margin({ bottom: 16 })

            // 邀请说明
            Column() {
              Text('将链接发送给目标用户，对方登录后打开链接即可加入家族。')
                .fontSize(13).fontColor(ThemeColors.textSecondary).lineHeight(22)
              if ((this.inviteMeta['maxUses'] as number) > 0) {
                Text(`最大使用次数：${this.inviteMeta['maxUses']}`)
                  .fontSize(12).fontColor(ThemeColors.textSecondary).margin({ top: 6 })
              }
              if (this.inviteMeta['expiresAt']) {
                Text(`有效期至：${this.inviteMeta['expiresAt']}`)
                  .fontSize(12).fontColor(ThemeColors.textSecondary).margin({ top: 4 })
              }
            }
            .width('100%')
          }
          .width('100%').padding(20).backgroundColor(Color.White).borderRadius(10)
          .margin({ top: 20, left: 16, right: 16 })
        } else {
          // 设置表单
          Column() {
            Text('邀请设置')
              .fontSize(16).fontWeight(FontWeight.Bold).fontColor(ThemeColors.textWarm)
              .margin({ bottom: 20 })

            // 最大使用次数
            Text('最大使用次数')
              .fontSize(13).fontColor(ThemeColors.textSecondary).margin({ bottom: 8 })
            Row() {
              Button('-')
                .fontSize(18).width(40).height(40).backgroundColor('#F5F7FA')
                .fontColor(ThemeColors.textSecondary).borderRadius(8)
                .onClick(() => { if (this.maxUses > 0) this.maxUses--; })
              Text(String(this.maxUses))
                .fontSize(20).fontWeight(FontWeight.Bold).fontColor('#303133')
                .margin({ left: 20, right: 20 })
              Button('+')
                .fontSize(18).width(40).height(40).backgroundColor('#F5F7FA')
                .fontColor(ThemeColors.textSecondary).borderRadius(8)
                .onClick(() => { if (this.maxUses < 999) this.maxUses++; })
            }
            Text('0 表示不限次数')
              .fontSize(11).fontColor(ThemeColors.textMuted).margin({ top: 4, bottom: 20 })

            // 有效期
            Text('有效期（天）')
              .fontSize(13).fontColor(ThemeColors.textSecondary).margin({ bottom: 8 })
            Row() {
              Button('-')
                .fontSize(18).width(40).height(40).backgroundColor('#F5F7FA')
                .fontColor(ThemeColors.textSecondary).borderRadius(8)
                .onClick(() => { if (this.expiresInDays > 0) this.expiresInDays--; })
              Text(String(this.expiresInDays))
                .fontSize(20).fontWeight(FontWeight.Bold).fontColor('#303133')
                .margin({ left: 20, right: 20 })
              Button('+')
                .fontSize(18).width(40).height(40).backgroundColor('#F5F7FA')
                .fontColor(ThemeColors.textSecondary).borderRadius(8)
                .onClick(() => { if (this.expiresInDays < 365) this.expiresInDays++; })
            }
            Text('0 表示永不过期')
              .fontSize(11).fontColor(ThemeColors.textMuted).margin({ top: 4 })

            // 生成按钮
            Button('生成邀请链接', { type: ButtonType.Capsule, stateEffect: true })
              .width('100%').height(48).fontSize(16).fontWeight(FontWeight.Medium)
              .backgroundColor(ThemeColors.primary).borderRadius(8).margin({ top: 30 })
              .loading(this.generating)
              .onClick(() => { this.handleGenerate(); })
          }
          .width('100%').padding(20).backgroundColor(Color.White).borderRadius(10)
          .margin({ top: 20, left: 16, right: 16 })
        }

        // 关闭按钮
        Button('关闭')
          .width('100%').height(44).fontSize(15)
          .backgroundColor('#F5F7FA').fontColor(ThemeColors.textSecondary).borderRadius(8)
          .margin({ top: 16, left: 16, right: 16 })
          .onClick(() => { router.back(); })
      }
      .layoutWeight(1).width('100%').backgroundColor('#FDFCF8')
    }
    .width('100%').height('100%')
  }
}
