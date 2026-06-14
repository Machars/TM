import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyInfo, CreateFamilyRequest, FamilyMember } from '../data/Models';
import { ThemeColors, generationOrderToLabel } from '../data/Constants';

/**
 * 家族设置页面
 * - 基本信息编辑（名称、宗族渊源、字辈谱等）
 * - 家族文化编辑（介绍、历史渊源、发展过程、族规族训）
 * - 族谱树设置（女儿支系、配偶节点）
 * - 解散家族（危险操作）
 */
@Entry
@Component
struct FamilySettingsPage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = true;
  @State family: FamilyInfo | null = null;
  @State myMember: FamilyMember | null = null;

  // 基本信息表单
  @State basicName: string = '';
  @State basicSurname: string = '';
  @State basicRegion: string = '';
  @State basicHallName: string = '';
  @State basicAncestralHome: string = '';
  @State basicGenerationPoem: string = '';
  @State basicFoundingAncestor: string = '';
  @State basicMigratedFrom: string = '';
  @State basicMigrationTime: string = '';
  @State basicBranchName: string = '';
  @State basicIncludeDaughters: boolean = false;
  @State basicIncludeSpouses: boolean = false;
  @State basicDescription: string = '';
  @State basicJoinMode: string = 'approval';
  @State basicMaxMembers: number = 100;

  @State basicSaving: boolean = false;

  // 文化表单
  @State cultureIntroduction: string = '';
  @State cultureHistory: string = '';
  @State cultureDevelopment: string = '';
  @State cultureFamilyRules: string = '';

  @State cultureSaving: boolean = false;

  // 解散
  @State disbandLoading: boolean = false;
  @State showDisbandConfirm: boolean = false;

  private familyId: number = 0;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    if (params && params['myMember']) {
      this.myMember = params['myMember'] as FamilyMember;
    }
    if (!this.familyId) {
      router.back();
      return;
    }
    this.fetchFamily();
  }

  async fetchFamily(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getDetail(this.familyId);
      this.family = res.data;
      this.initForms(res.data);
    } catch {
      router.back();
    }
    this.loading = false;
  }

  initForms(f: FamilyInfo): void {
    this.basicName = f.name || '';
    this.basicSurname = f.surname || '';
    this.basicRegion = f.region || '';
    this.basicHallName = f.hall_name || '';
    this.basicAncestralHome = f.ancestral_home || '';
    this.basicGenerationPoem = f.generation_poem || '';
    this.basicFoundingAncestor = f.founding_ancestor || '';
    this.basicMigratedFrom = f.migrated_from || '';
    this.basicMigrationTime = f.migration_time || '';
    this.basicBranchName = f.branch_name || '';
    this.basicIncludeDaughters = f.include_daughters === 1;
    this.basicIncludeSpouses = f.include_spouses === 1;
    this.basicDescription = f.description || '';
    this.basicJoinMode = f.join_mode || 'approval';
    this.basicMaxMembers = f.max_members || 100;
    this.cultureIntroduction = f.introduction || '';
    this.cultureHistory = f.history || '';
    this.cultureDevelopment = f.development || '';
    this.cultureFamilyRules = f.family_rules || '';
  }

  // 字辈谱逐字解析
  get poemChars(): string[] {
    return this.basicGenerationPoem.replace(/\s+/g, '').split('');
  }

  // 第几世标签
  poemLabel(index: number): string {
    return generationOrderToLabel(index + 1);
  }

  async saveBasic(): Promise<void> {
    if (!this.basicName.trim()) {
      promptAction.showToast({ message: '请输入家族名称' });
      return;
    }
    this.basicSaving = true;
    try {
      const data: Record<string, Object> = {
        name: this.basicName.trim(),
        surname: this.basicSurname.trim(),
        region: this.basicRegion.trim(),
        hall_name: this.basicHallName.trim(),
        ancestral_home: this.basicAncestralHome.trim(),
        generation_poem: this.basicGenerationPoem.trim(),
        founding_ancestor: this.basicFoundingAncestor.trim(),
        migrated_from: this.basicMigratedFrom.trim(),
        migration_time: this.basicMigrationTime.trim(),
        branch_name: this.basicBranchName.trim(),
        include_daughters: this.basicIncludeDaughters ? 1 : 0,
        include_spouses: this.basicIncludeSpouses ? 1 : 0,
        description: this.basicDescription.trim(),
        join_mode: this.basicJoinMode,
        max_members: this.basicMaxMembers
      };
      await FamilyApi.update(this.familyId, data as Partial<CreateFamilyRequest>);
      promptAction.showToast({ message: '基本信息已更新' });
      this.fetchFamily();
    } catch { /* handled */ }
    this.basicSaving = false;
  }

  async saveCulture(): Promise<void> {
    this.cultureSaving = true;
    try {
      const data: Record<string, Object> = {
        introduction: this.cultureIntroduction.trim(),
        history: this.cultureHistory.trim(),
        development: this.cultureDevelopment.trim(),
        family_rules: this.cultureFamilyRules.trim()
      };
      await FamilyApi.update(this.familyId, data as Partial<CreateFamilyRequest>);
      promptAction.showToast({ message: '文化信息已更新' });
      this.fetchFamily();
    } catch { /* handled */ }
    this.cultureSaving = false;
  }

  async handleDisband(): Promise<void> {
    this.disbandLoading = true;
    try {
      await FamilyApi.disband(this.familyId);
      promptAction.showToast({ message: '家族已解散' });
      router.replaceUrl({ url: 'pages/FamilyListPage' });
    } catch { /* handled */ }
    this.disbandLoading = false;
    this.showDisbandConfirm = false;
  }

  build() {
    Column() {
      // 顶部标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24)
          .height(24)
          .fillColor(Color.White)
          .onClick(() => { router.back(); })

        Text('⚙️ 家族设置')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .layoutWeight(1)
          .margin({ left: 8 })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      if (this.loading) {
        LoadingProgress()
          .width(40)
          .height(40)
          .margin({ top: 60 })
      } else {
        Scroll() {
          Column() {
            // ========== 基本信息 ==========
            this.sectionHeader('⚙️ 基本信息')
            Column() {
              this.formItem('家族名称', true) {
                TextInput({ text: this.basicName, placeholder: '家族名称' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(30)
                  .onChange((value: string) => { this.basicName = value; })
              }

              this.formItem('唯一标识', false) {
                TextInput({ text: `@${this.family?.code || ''}` })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#EBEEF5')
                  .padding({ left: 12, right: 12 })
                  .enabled(false)
              }

              // 宗族渊源
              Text('🏛️ 宗族渊源')
                .fontSize(13)
                .fontColor(ThemeColors.textMuted)
                .margin({ top: 16, bottom: 10 })

              this.formItem('姓氏') {
                TextInput({ text: this.basicSurname, placeholder: '如：李' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(10)
                  .onChange((value: string) => { this.basicSurname = value; })
              }

              this.formItem('所在地区') {
                TextInput({ text: this.basicRegion, placeholder: '如：广东梅州' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(30)
                  .onChange((value: string) => { this.basicRegion = value; })
              }

              this.formItem('堂号') {
                TextInput({ text: this.basicHallName, placeholder: '如：陇西堂' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(20)
                  .onChange((value: string) => { this.basicHallName = value; })
              }

              this.formItem('郡望') {
                TextInput({ text: this.basicAncestralHome, placeholder: '如：陇西郡' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(20)
                  .onChange((value: string) => { this.basicAncestralHome = value; })
              }

              this.formItem('房系分支') {
                TextInput({ text: this.basicBranchName, placeholder: '如：长房' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(20)
                  .onChange((value: string) => { this.basicBranchName = value; })
              }

              this.formItem('始迁祖') {
                TextInput({ text: this.basicFoundingAncestor, placeholder: '始迁祖姓名' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(30)
                  .onChange((value: string) => { this.basicFoundingAncestor = value; })
              }

              this.formItem('迁出地') {
                TextInput({ text: this.basicMigratedFrom, placeholder: '如：福建莆田' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(30)
                  .onChange((value: string) => { this.basicMigratedFrom = value; })
              }

              this.formItem('迁入时间') {
                TextInput({ text: this.basicMigrationTime, placeholder: '如：南宋绍兴年间' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .maxLength(30)
                  .onChange((value: string) => { this.basicMigrationTime = value; })
              }

              // 字辈谱
              Text('字辈谱')
                .fontSize(13)
                .fontColor(ThemeColors.textSecondary)
                .margin({ top: 10, bottom: 6 })
              TextInput({ text: this.basicGenerationPoem, placeholder: '家族辈分排行诗...' })
                .fontSize(14)
                .width('100%')
                .height(80)
                .borderRadius(6)
                .backgroundColor('#F5F7FA')
                .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                .maxLength(500)
                .onChange((value: string) => { this.basicGenerationPoem = value; })
              Text('家族辈分排行诗，每代取一字为名')
                .fontSize(10)
                .fontColor(ThemeColors.textMuted)
                .margin({ top: 4 })

              // 字辈预览
              if (this.poemChars.length > 0) {
                Column() {
                  Text('字辈预览：')
                    .fontSize(12)
                    .fontColor(ThemeColors.textMuted)
                    .margin({ bottom: 8 })
                  Row() {
                    ForEach(this.poemChars, (ch: string, idx: number) => {
                      Column() {
                        Text(ch)
                          .fontSize(18)
                          .fontWeight(FontWeight.Bold)
                          .fontColor('#5C4033')
                        Text(this.poemLabel(idx))
                          .fontSize(9)
                          .fontColor('#B8945C')
                          .margin({ top: 1 })
                      }
                      .padding({ top: 4, bottom: 4, left: 8, right: 8 })
                      .backgroundColor(Color.White)
                      .border({ width: 1, color: '#D4C5A9' })
                      .borderRadius(6)
                      .margin({ right: 6, bottom: 6 })
                    }, (ch: string, idx: number) => idx.toString())
                  }
                  .flexWrap(FlexWrap.Wrap)
                }
                .width('100%')
                .padding(12)
                .backgroundColor(ThemeColors.bgWarm)
                .border({ width: 1, color: '#E8D5B0' })
                .borderRadius(8)
                .margin({ top: 10 })
              }

              // 简介
              this.formItem('简介', false, 40) {
                TextInput({ text: this.basicDescription, placeholder: '家族简介...' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(80)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                  .maxLength(200)
                  .onChange((value: string) => { this.basicDescription = value; })
              }

              // 加入方式
              Row() {
                Text('加入方式')
                  .fontSize(13)
                  .fontColor(ThemeColors.textSecondary)
                  .width(80)
                Row() {
                  Button('审批加入')
                    .fontSize(12)
                    .height(32)
                    .backgroundColor(this.basicJoinMode === 'approval' ? ThemeColors.primary : '#F5F7FA')
                    .fontColor(this.basicJoinMode === 'approval' ? Color.White : ThemeColors.textSecondary)
                    .borderRadius(16)
                    .onClick(() => { this.basicJoinMode = 'approval'; })
                  Button('自由加入')
                    .fontSize(12)
                    .height(32)
                    .backgroundColor(this.basicJoinMode === 'free' ? ThemeColors.primary : '#F5F7FA')
                    .fontColor(this.basicJoinMode === 'free' ? Color.White : ThemeColors.textSecondary)
                    .borderRadius(16)
                    .margin({ left: 8 })
                    .onClick(() => { this.basicJoinMode = 'free'; })
                }
              }
              .width('100%')
              .alignItems(VerticalAlign.Center)
              .margin({ bottom: 10 })

              // 族谱树设置
              Text('🌳 族谱树设置')
                .fontSize(13)
                .fontColor(ThemeColors.textMuted)
                .margin({ top: 12, bottom: 10 })

              Row() {
                Text('女儿支系')
                  .fontSize(13)
                  .fontColor(ThemeColors.textSecondary)
                  .width(80)
                Toggle({ type: ToggleType.Switch, isOn: this.basicIncludeDaughters })
                  .onChange((isOn: boolean) => { this.basicIncludeDaughters = isOn; })
                Text(this.basicIncludeDaughters ? '展开' : '传统')
                  .fontSize(11)
                  .fontColor(ThemeColors.textMuted)
                  .margin({ left: 6 })
              }
              .width('100%')
              .margin({ bottom: 8 })
              Text('开启后外嫁女儿的子嗣也会在族谱树中展开')
                .fontSize(10)
                .fontColor(ThemeColors.textMuted)
                .margin({ bottom: 10 })

              Row() {
                Text('配偶节点')
                  .fontSize(13)
                  .fontColor(ThemeColors.textSecondary)
                  .width(80)
                Toggle({ type: ToggleType.Switch, isOn: this.basicIncludeSpouses })
                  .onChange((isOn: boolean) => { this.basicIncludeSpouses = isOn; })
                Text(this.basicIncludeSpouses ? '显示' : '隐藏')
                  .fontSize(11)
                  .fontColor(ThemeColors.textMuted)
                  .margin({ left: 6 })
              }
              .width('100%')
              .margin({ bottom: 8 })
              Text('开启后在成员节点旁显示配偶信息')
                .fontSize(10)
                .fontColor(ThemeColors.textMuted)
                .margin({ bottom: 10 })

              // 人数上限
              this.formItem('人数上限', false) {
                TextInput({ text: this.basicMaxMembers.toString(), placeholder: '人数上限' })
                  .type(InputType.Number)
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(40)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12 })
                  .onChange((value: string) => {
                    const n = parseInt(value);
                    if (!isNaN(n) && n > 0) this.basicMaxMembers = n;
                  })
              }

              Button('保存基本信息')
                .fontSize(14)
                .height(40)
                .width('100%')
                .backgroundColor(ThemeColors.primary)
                .fontColor(Color.White)
                .borderRadius(8)
                .margin({ top: 12 })
                .loading(this.basicSaving)
                .onClick(() => { this.saveBasic(); })
            }
            .padding(16)
            .backgroundColor(Color.White)
            .borderRadius(10)
            .margin({ top: 10, left: 12, right: 12 })
            .width('100%')

            // ========== 家族文化 ==========
            this.sectionHeader('📜 家族文化')

            Column() {
              this.formItem('家族介绍', false, 40) {
                TextInput({ text: this.cultureIntroduction, placeholder: '家族介绍...' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(100)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                  .maxLength(2000)
                  .onChange((value: string) => { this.cultureIntroduction = value; })
              }

              this.formItem('历史渊源', false, 40) {
                TextInput({ text: this.cultureHistory, placeholder: '家族历史渊源...' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(100)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                  .maxLength(2000)
                  .onChange((value: string) => { this.cultureHistory = value; })
              }

              this.formItem('发展过程', false, 40) {
                TextInput({ text: this.cultureDevelopment, placeholder: '发展过程...' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(100)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                  .maxLength(2000)
                  .onChange((value: string) => { this.cultureDevelopment = value; })
              }

              this.formItem('族规族训', false, 40) {
                TextInput({ text: this.cultureFamilyRules, placeholder: '族规族训...' })
                  .fontSize(14)
                  .layoutWeight(1)
                  .height(120)
                  .borderRadius(6)
                  .backgroundColor('#F5F7FA')
                  .padding({ left: 12, right: 12, top: 10, bottom: 10 })
                  .maxLength(2000)
                  .onChange((value: string) => { this.cultureFamilyRules = value; })
              }

              Button('保存文化信息')
                .fontSize(14)
                .height(40)
                .width('100%')
                .backgroundColor(ThemeColors.primary)
                .fontColor(Color.White)
                .borderRadius(8)
                .margin({ top: 12 })
                .loading(this.cultureSaving)
                .onClick(() => { this.saveCulture(); })
            }
            .padding(16)
            .backgroundColor(Color.White)
            .borderRadius(10)
            .margin({ top: 10, left: 12, right: 12 })
            .width('100%')

            // ========== 危险操作 ==========
            this.sectionHeader('⚠️ 危险操作', ThemeColors.danger)

            Column() {
              Text('解散家族将删除所有成员关系和相关数据，此操作不可恢复。')
                .fontSize(13)
                .fontColor(ThemeColors.textSecondary)
                .margin({ bottom: 14 })

              Button('💥 解散家族')
                .fontSize(14)
                .height(40)
                .width('100%')
                .backgroundColor(ThemeColors.danger)
                .fontColor(Color.White)
                .borderRadius(8)
                .loading(this.disbandLoading)
                .onClick(() => { this.showDisbandConfirm = true; })
            }
            .padding(16)
            .backgroundColor(Color.White)
            .borderRadius(10)
            .margin({ top: 10, left: 12, right: 12 })
            .width('100%')

            Blank().height(30)
          }
          .width('100%')
          .alignItems(HorizontalAlign.Center)
        }
        .layoutWeight(1)
        .scrollBar(BarState.Off)
        .backgroundColor('#F5F5F5')
      }

      // 解散确认弹窗
      if (this.showDisbandConfirm) {
        this.buildDisbandConfirm()
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor(Color.White)
  }

  @Builder sectionHeader(title: string, color?: string) {
    Row() {
      Text(title)
        .fontSize(15)
        .fontWeight(FontWeight.Bold)
        .fontColor(color || '#303133')
    }
    .width('100%')
    .padding({ left: 16, top: 18, bottom: 4 })
  }

  @Builder formItem(label: string, required?: boolean, labelWidth?: number) {
    Row() {
      Text(label)
        .fontSize(13)
        .fontColor(required ? ThemeColors.danger : ThemeColors.textSecondary)
        .width(labelWidth || 80)
    }
    .width('100%')
    .margin({ bottom: 8 })
  }

  @Builder buildDisbandConfirm() {
    Column() {
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#80000000')
    .position({ x: 0, y: 0 })
    .onClick(() => { this.showDisbandConfirm = false; })

    Column() {
      Column() {
        Text('⚠️ 确认解散家族')
          .fontSize(17)
          .fontWeight(FontWeight.Bold)
          .fontColor(ThemeColors.danger)
          .margin({ bottom: 14 })

        Text('解散家族将删除所有成员关系和相关数据，此操作不可恢复！')
          .fontSize(14)
          .fontColor(ThemeColors.textSecondary)
          .lineHeight(22)
          .margin({ bottom: 20 })
          .textAlign(TextAlign.Center)

        Row() {
          Button('取消')
            .fontSize(14)
            .height(40)
            .layoutWeight(1)
            .backgroundColor('#F5F7FA')
            .fontColor(ThemeColors.textSecondary)
            .borderRadius(8)
            .onClick(() => { this.showDisbandConfirm = false; })

          Button('确认解散')
            .fontSize(14)
            .height(40)
            .layoutWeight(1)
            .backgroundColor(ThemeColors.danger)
            .fontColor(Color.White)
            .borderRadius(8)
            .margin({ left: 12 })
            .onClick(() => { this.handleDisband(); })
        }
        .width('100%')
      }
      .padding(24)
      .backgroundColor(Color.White)
      .borderRadius(16)
      .margin({ left: 32, right: 32 })
    }
    .width('100%')
    .position({ x: 0, y: 0 })
    .height('100%')
    .justifyContent(FlexAlign.Center)
  }
}
