import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { AuthStore } from '../store/AuthStore';
import { InviteInfo } from '../data/Models';
import { ThemeColors } from '../data/Constants';

@Entry
@Component
struct InviteAcceptPage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = true;
  @State joining: boolean = false;
  @State joined: boolean = false;
  @State error: string = '';
  @State inviteInfo: InviteInfo | null = null;

  private inviteCode: string = '';

  aboutToAppear(): void {
    // 从路由参数获取邀请码
    const params = router.getParams() as Record<string, Object>;
    if (params && params['code']) {
      this.inviteCode = params['code'] as string;
    }

    if (!this.isLoggedIn) {
      router.replaceUrl({
        url: 'pages/LoginPage',
        params: { redirect: `invite/${this.inviteCode}` }
      } as Record<string, Object>);
      return;
    }

    this.fetchInvite();
  }

  async fetchInvite(): Promise<void> {
    try {
      const res = await FamilyApi.getInvite(this.inviteCode);
      this.inviteInfo = res.data;
    } catch (e) {
      this.error = (e as Error).message || '邀请链接无效';
    }
    this.loading = false;
  }

  async handleJoin(): Promise<void> {
    this.joining = true;
    try {
      const res = await FamilyApi.acceptInvite(this.inviteCode);
      this.joined = true;
      promptAction.showToast({ message: '加入成功！' });
      const familyId = res.data?.familyId || 0;
      // 延迟跳转
      setTimeout(() => {
        router.replaceUrl({ url: 'pages/FamilyHomePage', params: { familyId: familyId } as Record<string, Object> });
      }, 800);
    } catch (e) {
      this.error = (e as Error).message || '加入失败';
    }
    this.joining = false;
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24)
          .height(24)
          .fillColor(Color.White)
          .onClick(() => {
            router.back();
          })

        Text('加入家族')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .margin({ left: 12 })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      // 主体
      Column() {
        if (this.loading) {
          LoadingProgress()
            .width(40)
            .height(40)
            .margin({ top: 80 })
          Text('加载中...')
            .fontColor(ThemeColors.textSecondary)
            .margin({ top: 12 })
        } else if (this.error) {
          // 错误状态
          Column() {
            Text('😢')
              .fontSize(56)
              .margin({ bottom: 16 })
            Text(this.error)
              .fontSize(16)
              .fontColor(ThemeColors.danger)
              .fontWeight(FontWeight.Medium)
              .margin({ bottom: 8 })
            Text('邀请链接无效或已失效')
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
              .margin({ bottom: 24 })

            Button('返回家族广场')
              .fontSize(15)
              .height(44)
              .backgroundColor(ThemeColors.primary)
              .borderRadius(8)
              .onClick(() => {
                router.replaceUrl({ url: 'pages/FamilyListPage' });
              })
          }
          .width('100%')
          .padding(32)
          .justifyContent(FlexAlign.Center)
        } else if (this.inviteInfo) {
          // 邀请信息
          Column() {
            // 头像占位
            Column() {
              Text(this.inviteInfo.family_name?.charAt(0) || '?')
                .fontSize(32)
                .fontColor(Color.White)
                .fontWeight(FontWeight.Bold)
            }
            .width(72)
            .height(72)
            .borderRadius(36)
            .backgroundColor(ThemeColors.primary)
            .justifyContent(FlexAlign.Center)
            .margin({ bottom: 12 })

            // 家族名称
            Text(this.inviteInfo.family_name)
              .fontSize(22)
              .fontWeight(FontWeight.Bold)
              .fontColor('#303133')
              .margin({ bottom: 4 })

            // 姓氏
            if (this.inviteInfo.family_surname) {
              Text(`${this.inviteInfo.family_surname}氏家族`)
                .fontSize(15)
                .fontColor(ThemeColors.textWarm)
                .margin({ bottom: 24 })
            }

            // 邀请详情卡片
            Column() {
              this.infoRow('邀请人', this.inviteInfo.inviter_nickname || '族长/长老')
              if (this.inviteInfo.max_uses > 0) {
                this.infoRow('剩余次数', `${this.inviteInfo.remaining} / ${this.inviteInfo.max_uses}`)
              }
              if (this.inviteInfo.expires_at) {
                this.infoRow('有效期至', this.inviteInfo.expires_at)
              }
            }
            .width('100%')
            .padding(16)
            .backgroundColor('#FAFAFA')
            .borderRadius(8)
            .margin({ bottom: 24 })

            // 操作按钮
            Button(this.joined ? '✅ 已加入' : '🎉 加入家族')
              .width('100%')
              .height(48)
              .fontSize(16)
              .fontWeight(FontWeight.Medium)
              .backgroundColor(this.joined ? '#67C23A' : ThemeColors.primary)
              .borderRadius(8)
              .enabled(!this.joined && !this.joining)
              .loading(this.joining)
              .onClick(() => {
                this.handleJoin();
              })
          }
          .width('100%')
          .padding(32)
        }
      }
      .layoutWeight(1)
      .width('100%')
      .justifyContent(FlexAlign.Center)
      .backgroundColor('#FDFCF8')
    }
    .width('100%')
    .height('100%')
  }

  @Builder infoRow(label: string, value: string) {
    Row() {
      Text(label)
        .fontSize(14)
        .fontColor(ThemeColors.textSecondary)
      Blank()
      Text(value)
        .fontSize(14)
        .fontWeight(FontWeight.Medium)
        .fontColor('#303133')
    }
    .width('100%')
    .padding({ top: 8, bottom: 8 })
    .border({
      width: { bottom: 1 },
      color: '#EBEEF5'
    })
  }
}
