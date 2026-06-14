import { router, promptAction } from '@kit.ArkUI';
import { AuthStore } from '../store/AuthStore';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyInfo, FamilyMember } from '../data/Models';
import { ThemeColors } from '../data/Constants';
import { FamilyMembersTab } from '../components/FamilyMembersTab';

@Entry
@Component
struct FamilyHomePage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = false;
  @State family: FamilyInfo | null = null;
  @State myMember: FamilyMember | null = null;
  @State currentTab: number = 0;
  @State tabTitles: string[] = ['概览', '文化', '成员', '族谱', '更多'];

  private familyId: number = 0;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    if (!this.familyId) {
      router.back();
      return;
    }
    this.fetchFamily();
    this.fetchMyMember();
  }

  async fetchFamily(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getDetail(this.familyId);
      this.family = res.data;
    } catch {
      router.back();
    }
    this.loading = false;
  }

  async fetchMyMember(): Promise<void> {
    if (!this.isLoggedIn) {
      return;
    }
    try {
      const res = await FamilyApi.myFamily();
      if (res.data && (res.data as Record<string, Object>)['family_id'] === this.familyId) {
        this.myMember = res.data as FamilyMember;
      }
    } catch {
      this.myMember = null;
    }
  }

  // 权限判断
  get canEdit(): boolean {
    if (!this.myMember) return false;
    return this.myMember.position === 'owner';
  }

  get canManageMembers(): boolean {
    if (!this.myMember) return false;
    return this.myMember.position === 'owner' || this.myMember.position === 'elder';
  }

  goSettings(): void {
    router.pushUrl({ url: 'pages/FamilySettingsPage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  goFinance(): void {
    router.pushUrl({ url: 'pages/FamilyFinancePage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  goAnnouncements(): void {
    router.pushUrl({ url: 'pages/FamilyAnnouncementsPage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  goApplications(): void {
    router.pushUrl({ url: 'pages/FamilyApplicationsPage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  goTree(): void {
    router.pushUrl({ url: 'pages/FamilyTreePage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  goMyProfile(): void {
    router.pushUrl({ url: 'pages/MyFamilyProfilePage', params: { familyId: this.familyId } as Record<string, Object> });
  }

  build() {
    Column() {
      // 顶部标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24)
          .height(24)
          .fillColor(Color.White)
          .onClick(() => {
            router.back();
          })

        Text(this.family?.name || '加载中...')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .layoutWeight(1)
          .maxLines(1)
          .margin({ left: 8 })

        if (this.canEdit) {
          Image($r('sys.media.ohos_ic_public_settings'))
            .width(24)
            .height(24)
            .fillColor(Color.White)
            .onClick(() => {
              this.goSettings();
            })
        }
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      if (this.loading) {
        LoadingProgress()
          .width(40)
          .height(40)
          .margin({ top: 80 })
      } else if (this.family) {
        // 身份条
        if (this.myMember) {
          Row() {
            Text(`👤 ${this.myMember.nickname}`)
              .fontSize(13)
              .fontColor(ThemeColors.textWarm)
              .layoutWeight(1)

            Text(this.myMember.position === 'owner' ? '👑 族长' :
              this.myMember.position === 'elder' ? '🌟 长老' : '👤 成员')
              .fontSize(12)
              .fontColor(Color.White)
              .padding({ left: 10, right: 10, top: 3, bottom: 3 })
              .borderRadius(10)
              .backgroundColor(this.myMember.position === 'owner' ? ThemeColors.danger :
                this.myMember.position === 'elder' ? ThemeColors.warning : ThemeColors.info)
          }
          .width('100%')
          .padding({ left: 16, right: 16, top: 8, bottom: 8 })
          .backgroundColor(ThemeColors.bgWarm2)
        }

        // Tab 栏
        Tabs({ index: this.currentTab }) {
          TabContent() {
            FamilyOverviewTab({
              family: this.family!,
              myMember: this.myMember,
              onRefreshFamily: () => this.fetchFamily()
            })
          }
          .tabBar(this.tabBar('概览'))

          TabContent() {
            FamilyCultureTab({
              family: this.family!,
              myMember: this.myMember
            })
          }
          .tabBar(this.tabBar('文化'))

          TabContent() {
            FamilyMembersTab({
              familyId: this.familyId,
              myMember: this.myMember,
              canManage: this.canManageMembers,
              onRefresh: () => {
                this.fetchFamily();
                this.fetchMyMember();
              }
            })
          }
          .tabBar(this.tabBar('成员'))

          TabContent() {
            // 族谱 Tab — 跳转到独立页面
            Column() {
              Text('🌳')
                .fontSize(56)
                .margin({ bottom: 12 })
              Text('点击查看家族族谱')
                .fontSize(15)
                .fontColor(ThemeColors.textSecondary)
                .margin({ bottom: 20 })

              Button('查看族谱树')
                .fontSize(16)
                .height(48)
                .backgroundColor(ThemeColors.primary)
                .borderRadius(8)
                .padding({ left: 32, right: 32 })
                .onClick(() => {
                  this.goTree();
                })
            }
            .width('100%')
            .height('100%')
            .justifyContent(FlexAlign.Center)
          }
          .tabBar(this.tabBar('族谱'))

          TabContent() {
            // 更多 Tab — 快捷入口
            Scroll() {
              Column() {
                this.moreItem('💰 家族财务', '收支记录与余额管理', () => { this.goFinance(); })
                this.moreItem('📢 公告管理', '发布与查看家族公告', () => { this.goAnnouncements(); })
                this.moreItem('📋 入族申请', '审核加入家族的申请', () => { this.goApplications(); })
                this.moreItem('👤 我的档案', '查看我的族谱档案', () => { this.goMyProfile(); })
                if (this.canEdit) {
                  this.moreItem('⚙️ 家族设置', '编辑家族信息与设置', () => { this.goSettings(); })
                }
                Blank().height(30)
              }
              .width('100%')
              .padding(16)
            }
            .layoutWeight(1)
          }
          .tabBar(this.tabBar('更多'))
        }
        .barMode(BarMode.Fixed)
        .barHeight(48)
        .barBackgroundColor(Color.White)
        .layoutWeight(1)
        .onChange((index: number) => {
          this.currentTab = index;
        })
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#F5F5F5')
  }

  @Builder tabBar(text: string) {
    Text(text)
      .fontSize(14)
      .fontWeight(this.currentTab === this.tabTitles.indexOf(text) ? FontWeight.Bold : FontWeight.Normal)
      .fontColor(this.currentTab === this.tabTitles.indexOf(text) ? ThemeColors.primary : ThemeColors.textSecondary)
      .padding({ top: 4, bottom: 4 })
  }

  @Builder moreItem(label: string, desc: string, action: () => void) {
    Row() {
      Column() {
        Text(label)
          .fontSize(15)
          .fontWeight(FontWeight.Medium)
          .fontColor('#303133')
        Text(desc)
          .fontSize(12)
          .fontColor(ThemeColors.textSecondary)
          .margin({ top: 2 })
      }
      .alignItems(HorizontalAlign.Start)
      .layoutWeight(1)

      Image($r('sys.media.ohos_ic_public_arrow_right'))
        .width(20)
        .height(20)
        .fillColor(ThemeColors.textMuted)
    }
    .width('100%')
    .padding({ top: 14, bottom: 14, left: 16, right: 16 })
    .backgroundColor(Color.White)
    .borderRadius(8)
    .margin({ bottom: 8 })
    .onClick(() => {
      action();
    })
  }
}

// ============ 子组件：概览 Tab ============
@Component
struct FamilyOverviewTab {
  @Prop family: FamilyInfo;
  @Prop myMember: FamilyMember | null;
  onRefreshFamily: () => void = () => {};

  build() {
    Scroll() {
      Column() {
        // 家族简介卡片
        Column() {
          Text('📋 家族简介')
            .fontSize(16)
            .fontWeight(FontWeight.Bold)
            .fontColor(ThemeColors.textWarm)
            .margin({ bottom: 12 })

          Text(this.family.description || '暂无简介')
            .fontSize(14)
            .fontColor('#606266')
            .lineHeight(24)
            .width('100%')

          Divider()
            .margin({ top: 12, bottom: 12 })

          // 基本信息网格
          Grid() {
            GridItem() { this.descItem('家族名称', this.family.name) }
            GridItem() { this.descItem('唯一标识', `@${this.family.code}`) }
            if (this.family.surname) {
              GridItem() { this.descItem('家族姓氏', `${this.family.surname}氏`) }
            }
            if (this.family.region) {
              GridItem() { this.descItem('所在地区', `📍 ${this.family.region}`) }
            }
            if (this.family.hall_name) {
              GridItem() { this.descItem('堂号', `🏛️ ${this.family.hall_name}`) }
            }
            if (this.family.ancestral_home) {
              GridItem() { this.descItem('郡望', `📖 ${this.family.ancestral_home}`) }
            }
            if (this.family.branch_name) {
              GridItem() { this.descItem('房系分支', `🏠 ${this.family.branch_name}`) }
            }
            if (this.family.founding_ancestor) {
              GridItem() { this.descItem('始迁祖', `🧭 ${this.family.founding_ancestor}`) }
            }
            GridItem() { this.descItem('创建时间', this.family.created_at || '-') }
            GridItem() { this.descItem('成员人数', `${this.family.member_count || 0}人`) }
            GridItem() { this.descItem('加入方式', this.family.join_mode === 'free' ? '自由加入' : '审批加入') }
            GridItem() { this.descItem('族长', this.family.owner_nickname || '-') }
          }
          .columnsTemplate('1fr 1fr')
          .columnsGap(10)
          .rowsGap(6)
        }
        .width('100%')
        .padding(16)
        .backgroundColor(Color.White)
        .borderRadius(10)
        .margin({ top: 12, left: 12, right: 12 })

        // 字辈谱
        if (this.family.generation_poem) {
          Column() {
            Row() {
              Text('📜 字辈谱')
                .fontSize(16)
                .fontWeight(FontWeight.Bold)
                .fontColor(ThemeColors.textWarm)
              Text('辈分排行诗')
                .fontSize(11)
                .fontColor('#B8945C')
                .backgroundColor('#FDF3E0')
                .padding({ left: 8, right: 8, top: 2, bottom: 2 })
                .borderRadius(8)
                .margin({ left: 8 })
            }
            .margin({ bottom: 12 })

            Text(this.family.generation_poem)
              .fontSize(18)
              .fontColor('#5C4033')
              .lineHeight(36)
              .textAlign(TextAlign.Center)
              .letterSpacing(6)
              .padding({ top: 12, bottom: 12, left: 16, right: 16 })
              .backgroundColor('#FFFBEB')
              .borderRadius(8)
              .border({ width: 1, color: '#E8D5B0', style: BorderStyle.Dashed })

            Text('家族辈分排行诗，每代族人取一字为名，以明长幼尊卑')
              .fontSize(12)
              .fontColor('#B8945C')
              .textAlign(TextAlign.Center)
              .margin({ top: 10 })
          }
          .width('100%')
          .padding(16)
          .backgroundColor(Color.White)
          .borderRadius(10)
          .margin({ top: 12, left: 12, right: 12 })
        }

        Blank().height(20)
      }
      .width('100%')
    }
    .layoutWeight(1)
    .scrollBar(BarState.Off)
    .backgroundColor('#F5F5F5')
  }

  @Builder descItem(label: string, value: string) {
    Column() {
      Text(label)
        .fontSize(11)
        .fontColor(ThemeColors.textSecondary)
        .margin({ bottom: 4 })
      Text(value)
        .fontSize(13)
        .fontColor('#303133')
        .maxLines(2)
    }
    .width('100%')
    .padding({ top: 6, bottom: 6 })
    .alignItems(HorizontalAlign.Start)
  }
}

// ============ 子组件：文化 Tab ============
@Component
struct FamilyCultureTab {
  @Prop family: FamilyInfo;
  @Prop myMember: FamilyMember | null;

  build() {
    Scroll() {
      Column() {
        // 姓氏名片
        if (this.family.surname || this.family.region) {
          Row() {
            if (this.family.surname) {
              Row() {
                Text(this.family.surname)
                  .fontSize(32)
                  .fontWeight(FontWeight.Bold)
                  .fontColor('#8B5E3C')
                Text('氏')
                  .fontSize(16)
                  .fontColor('#B8945C')
                  .margin({ left: 2 })
              }
              .alignItems(VerticalAlign.Bottom)
            }
            if (this.family.region) {
              Text(`📍 ${this.family.region}`)
                .fontSize(14)
                .fontColor('#8B7355')
                .margin({ left: 16 })
            }
          }
          .width('100%')
          .padding(16)
          .backgroundColor(Color.White)
          .borderRadius(10)
          .margin({ top: 12, left: 12, right: 12 })
        }

        // 始迁祖渊源
        if (this.family.founding_ancestor || this.family.migrated_from) {
          Row() {
            Text('🧭')
              .fontSize(30)
              .margin({ right: 12 })
            Column() {
              Text('始迁祖渊源')
                .fontSize(14)
                .fontWeight(FontWeight.Medium)
                .fontColor('#5C4033')
                .margin({ bottom: 4 })
              Text() {
                if (this.family.founding_ancestor) {
                  Span('始祖 ')
                  Span(this.family.founding_ancestor)
                    .fontWeight(FontWeight.Bold)
                    .fontColor('#8B5E3C')
                    .fontSize(16)
                  if (this.family.migrated_from) {
                    Span(` 自 ${this.family.migrated_from} 迁来`)
                  }
                  if (this.family.migration_time) {
                    Span(`，时值 ${this.family.migration_time}`)
                  }
                } else {
                  Span(`迁出地：${this.family.migrated_from}`)
                  if (this.family.migration_time) {
                    Span(`（${this.family.migration_time}）`)
                  }
                }
              }
              .fontSize(14)
              .fontColor('#303133')
            }
            .layoutWeight(1)
            .alignItems(HorizontalAlign.Start)
          }
          .width('100%')
          .padding(16)
          .backgroundColor('#F0F7FF')
          .borderRadius(10)
          .margin({ top: 12, left: 12, right: 12 })
          .border({ width: 1, color: '#C4D5E8' })
        }

        // 字辈谱
        if (this.family.generation_poem) {
          Column() {
            Text('📜 字辈谱 · 辈分排行诗')
              .fontSize(14)
              .fontWeight(FontWeight.Medium)
              .fontColor('#8B7355')
              .textAlign(TextAlign.Center)
              .letterSpacing(2)
              .margin({ bottom: 14 })

            Text(this.family.generation_poem)
              .fontSize(18)
              .fontColor('#3E2723')
              .lineHeight(38)
              .textAlign(TextAlign.Center)
              .letterSpacing(6)
              .padding({ top: 8, bottom: 8 })

            Text('凡我族人，依字辈命名，以明长幼尊卑，传承有序')
              .fontSize(11)
              .fontColor('#B8945C')
              .textAlign(TextAlign.Center)
              .letterSpacing(1)
              .margin({ top: 12 })
          }
          .width('100%')
          .padding(24)
          .backgroundColor(ThemeColors.bgWarm)
          .borderRadius(10)
          .margin({ top: 12, left: 12, right: 12 })
          .border({ width: 1, color: '#D4C5A9' })
        }

        // 家族介绍
        this.cultureCard('🏛️ 家族介绍', this.family.introduction,
        '暂无家族介绍，族长可以在家族设置中完善')

        // 历史渊源
        this.cultureCard('📖 历史渊源', this.family.history,
        '暂无历史渊源记载')

        // 发展过程
        this.cultureCard('🌱 发展过程', this.family.development,
        '暂无发展过程记录')

        // 族规族训
        this.rulesCard('📜 族规族训', this.family.family_rules)

        Blank().height(20)
      }
      .width('100%')
    }
    .layoutWeight(1)
    .scrollBar(BarState.Off)
    .backgroundColor('#F5F5F5')
  }

  @Builder cultureCard(title: string, content: string | undefined, emptyText: string) {
    Column() {
      Text(title)
        .fontSize(15)
        .fontWeight(FontWeight.Bold)
        .fontColor('#303133')
        .margin({ bottom: 10 })

      if (content) {
        Text(content)
          .fontSize(14)
          .fontColor('#303133')
          .lineHeight(24)
      } else {
        Text(emptyText)
          .fontSize(13)
          .fontColor(ThemeColors.textMuted)
          .textAlign(TextAlign.Center)
      }
    }
    .width('100%')
    .padding(16)
    .backgroundColor(Color.White)
    .borderRadius(10)
    .margin({ top: 12, left: 12, right: 12 })
  }

  @Builder rulesCard(title: string, content: string | undefined) {
    Column() {
      Text(title)
        .fontSize(15)
        .fontWeight(FontWeight.Bold)
        .fontColor('#303133')
        .margin({ bottom: 10 })

      if (content) {
        Text(content)
          .fontSize(15)
          .fontColor('#5C4033')
          .lineHeight(30)
          .padding(20)
          .backgroundColor(ThemeColors.bgWarm)
          .borderRadius(4)
          .border({ width: { left: 4 }, color: '#D4A853' })
      } else {
        Column() {
          Text('暂无族规族训')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
          Text('族规族训是家族的精神传承，可在家族设置中编写')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
            .margin({ top: 4 })
        }
        .width('100%')
        .alignItems(HorizontalAlign.Center)
        .padding({ top: 16, bottom: 16 })
      }
    }
    .width('100%')
    .padding(16)
    .backgroundColor(Color.White)
    .borderRadius(10)
    .margin({ top: 12, left: 12, right: 12 })
  }
}

