import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyMember } from '../data/Models';
import { ThemeColors, positionLabel, lineageStatusLabel, generationOrderToLabel } from '../data/Constants';

@Entry
@Component
struct MyFamilyProfilePage {
  @State loading: boolean = true;
  @State member: FamilyMember | null = null;
  @State familyId: number = 0;
  @State members: FamilyMember[] = [];

  // 编辑状态
  @State editing: boolean = false;
  @State saving: boolean = false;

  // 编辑表单
  @State editRealName: string = '';
  @State editGender: string = '';
  @State editGeneration: string = '';
  @State editParentId: number | null = null;
  @State editStyleName: string = '';
  @State editSiblingRank: number = 0;
  @State editLineageStatus: string = 'main';
  @State editBirthDate: string = '';
  @State editDeathDate: string = '';
  @State editEducation: string = '';
  @State editOccupation: string = '';
  @State editSpouseName: string = '';
  @State editPhone: string = '';
  @State editWechat: string = '';
  @State editQq: string = '';
  @State editAddress: string = '';

  // 字辈推算
  @State predictedChar: string = '';
  @State predictedLabel: string = '';

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params) {
      this.familyId = params['familyId'] as number || 0;
    }
    this.fetchMember();
  }

  async fetchMember(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getMembers(this.familyId);
      this.members = res.data || [];
      // 取 myMember（第一个匹配的当前用户成员）
      // 简化：取列表第一个（实际通过 myFamily API 获取）
      if (this.members.length > 0) {
        this.member = this.members[0];
      }
    } catch { /* handled */ }
    this.loading = false;
  }

  onParentChange(pid: number | null): void {
    this.editParentId = pid;
    this.predictedChar = '';
    this.predictedLabel = '';
    if (pid) {
      const parent = this.members.find(m => m.id === pid);
      if (parent) {
        const order = (parent.generation_order || 0) + 1;
        this.predictedLabel = generationOrderToLabel(order);
      }
    } else {
      this.predictedLabel = '始祖';
    }
  }

  get parentOptions(): FamilyMember[] {
    return this.members.filter(m =>
      m.id !== this.member?.id && m.lineage_status !== 'married_out'
    );
  }

  get parentName(): string {
    if (!this.member?.parent_id) return '始祖';
    const p = this.members.find(m => m.id === this.member!.parent_id);
    return p ? (p.real_name || p.nickname || p.username || '-') : '-';
  }

  openEditDialog(): void {
    const m = this.member;
    if (!m) return;
    this.editRealName = m.real_name || '';
    this.editGender = m.gender || '';
    this.editGeneration = m.generation || '';
    this.editParentId = m.parent_id || null;
    this.editStyleName = m.style_name || '';
    this.editSiblingRank = m.sibling_rank || 0;
    this.editLineageStatus = m.lineage_status || 'main';
    this.editBirthDate = m.birth_date || '';
    this.editDeathDate = m.death_date || '';
    this.editEducation = m.education || '';
    this.editOccupation = m.occupation || '';
    this.editSpouseName = m.spouse_name || '';
    this.editPhone = m.phone || '';
    this.editWechat = m.wechat || '';
    this.editQq = m.qq || '';
    this.editAddress = m.address || '';
    this.onParentChange(m.parent_id || null);
    this.editing = true;
  }

  async handleSave(): Promise<void> {
    if (!this.editGender) {
      promptAction.showToast({ message: '请选择性别' });
      return;
    }
    this.saving = true;
    try {
      const data: Record<string, Object> = {
        real_name: this.editRealName.trim(),
        gender: this.editGender,
        generation: this.editGeneration.trim() || this.predictedLabel,
        generation_char: this.predictedChar || this.member?.generation_char || '',
        parent_id: this.editParentId,
        style_name: this.editStyleName.trim(),
        sibling_rank: this.editSiblingRank,
        lineage_status: this.editLineageStatus,
        birth_date: this.editBirthDate.trim(),
        death_date: this.editDeathDate.trim(),
        education: this.editEducation.trim(),
        occupation: this.editOccupation.trim(),
        spouse_name: this.editSpouseName.trim(),
        phone: this.editPhone.trim(),
        wechat: this.editWechat.trim(),
        qq: this.editQq.trim(),
        address: this.editAddress.trim()
      };
      await FamilyApi.updateMemberProfile(this.familyId, this.member?.user_id || 0, data as Partial<FamilyMember>);
      promptAction.showToast({ message: '档案更新成功' });
      this.editing = false;
      this.fetchMember();
    } catch { /* handled */ }
    this.saving = false;
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24).height(24).fillColor(Color.White)
          .onClick(() => { router.back(); })
        Text('👤 我的族谱档案')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ left: 12 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      if (this.loading) {
        LoadingProgress().width(40).height(40).margin({ top: 80 })
      } else if (this.member) {
        // 编辑模式
        if (this.editing) {
          Scroll() {
            Column() {
              this.inputLabel('姓名')
              TextInput({ placeholder: '族名', text: this.editRealName })
                .height(44).fontSize(15).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editRealName = v; })

              this.inputLabel('性别 *')
              Row() {
                Button('男')
                  .fontSize(14).height(40).layoutWeight(1)
                  .backgroundColor(this.editGender === 'male' ? ThemeColors.primary : '#F5F7FA')
                  .fontColor(this.editGender === 'male' ? Color.White : ThemeColors.textSecondary).borderRadius(8)
                  .onClick(() => { this.editGender = 'male'; })
                Button('女')
                  .fontSize(14).height(40).layoutWeight(1).margin({ left: 8 })
                  .backgroundColor(this.editGender === 'female' ? ThemeColors.primary : '#F5F7FA')
                  .fontColor(this.editGender === 'female' ? Color.White : ThemeColors.textSecondary).borderRadius(8)
                  .onClick(() => { this.editGender = 'female'; })
              }.width('100%')

              this.inputLabel('辈分/世代')
              TextInput({ placeholder: this.predictedLabel ? `自动：${this.predictedLabel}` : '如：三世', text: this.editGeneration })
                .height(44).fontSize(15).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editGeneration = v; })

              this.inputLabel('父节点')
              Row() {
                ForEach(this.parentOptions.slice(0, 6), (m: FamilyMember) => {
                  Button(m.real_name || m.nickname || m.username || '-')
                    .fontSize(12).height(30)
                    .backgroundColor(this.editParentId === m.id ? ThemeColors.primary : '#F5F7FA')
                    .fontColor(this.editParentId === m.id ? Color.White : ThemeColors.textSecondary)
                    .borderRadius(15).margin({ right: 6, top: 4 })
                    .onClick(() => {
                      this.onParentChange(this.editParentId === m.id ? null : m.id);
                    })
                })
              }.width('100%').flexWrap(FlexWrap.Wrap)

              if (this.predictedLabel) {
                Text(`推算辈分：${this.predictedLabel}${this.predictedChar ? ` 字辈：${this.predictedChar}` : ''}`)
                  .fontSize(12).fontColor(ThemeColors.primary).margin({ top: 6 })
              }

              // 更多字段（简化输入）
              this.inputLabel('字')
              TextInput({ placeholder: '字', text: this.editStyleName }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editStyleName = v; })
              this.inputLabel('生辰')
              TextInput({ placeholder: '如：庚子年', text: this.editBirthDate }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editBirthDate = v; })
              this.inputLabel('忌日')
              TextInput({ placeholder: '如：甲辰年', text: this.editDeathDate }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editDeathDate = v; })
              this.inputLabel('配偶')
              TextInput({ placeholder: '配偶姓名', text: this.editSpouseName }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editSpouseName = v; })
              this.inputLabel('学历')
              TextInput({ placeholder: '学历', text: this.editEducation }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editEducation = v; })
              this.inputLabel('职业')
              TextInput({ placeholder: '职业', text: this.editOccupation }).height(40).fontSize(14)
                .backgroundColor(Color.White).borderRadius(8).borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.editOccupation = v; })

              // 按钮
              Row() {
                Button('取消')
                  .fontSize(15).height(44).layoutWeight(1)
                  .backgroundColor('#F5F7FA').fontColor(ThemeColors.textSecondary).borderRadius(8)
                  .onClick(() => { this.editing = false; })
                Button('保存')
                  .fontSize(15).height(44).layoutWeight(1).margin({ left: 10 })
                  .backgroundColor(ThemeColors.primary).fontColor(Color.White).borderRadius(8)
                  .loading(this.saving)
                  .onClick(() => { this.handleSave(); })
              }.width('100%').margin({ top: 20, bottom: 30 })
            }
            .width('100%').padding({ left: 16, right: 16 })
          }
          .layoutWeight(1).scrollBar(BarState.Off).backgroundColor('#FDFCF8')
        } else {
          // 查看模式
          Scroll() {
            Column() {
              // 头部
              Column() {
                Column() {
                  Text((this.member.real_name || this.member.nickname || this.member.username || '?')[0])
                    .fontSize(32).fontColor(Color.White).fontWeight(FontWeight.Bold)
                }
                .width(72).height(72).borderRadius(36).backgroundColor(ThemeColors.primary)
                .justifyContent(FlexAlign.Center).margin({ bottom: 10 })

                if (this.member.real_name) {
                  Text(this.member.real_name)
                    .fontSize(22).fontWeight(FontWeight.Bold).fontColor('#8B5E3C').margin({ bottom: 2 })
                }
                Text(this.member.nickname || this.member.username)
                  .fontSize(15).fontColor('#303133').margin({ bottom: 8 })

                Button('✏️ 编辑档案')
                  .fontSize(13).height(34).backgroundColor(ThemeColors.primary).fontColor(Color.White).borderRadius(17)
                  .onClick(() => { this.openEditDialog(); })

                Text('加入于 ' + (this.member.joined_at || '-'))
                  .fontSize(12).fontColor(ThemeColors.textMuted).margin({ top: 8 })
              }
              .width('100%').padding(20).backgroundColor(Color.White).borderRadius(10)
              .margin({ top: 16, left: 16, right: 16 }).alignItems(HorizontalAlign.Center)

              // 信息
              this.infoSection('📋 基本信息', [
                ['世代', this.member.generation || '-'],
                ['字辈', this.member.generation_char || '-'],
                ['排行', this.member.sibling_rank ? `第${toChineseRank(this.member.sibling_rank)}` : '-'],
                ['父节点', this.parentName],
                ['字', this.member.style_name || '-'],
                ['生辰', this.member.birth_date || '-'],
                ['忌日', this.member.death_date || '-'],
                ['世系状态', lineageStatusLabel(this.member.lineage_status)]
              ])

              if (this.member.spouse_name) {
                this.infoSection('💑 配偶', [['配偶', this.member.spouse_name]])
              }

              if (this.member.education || this.member.occupation) {
                const items: string[][] = [];
                if (this.member.education) items.push(['学历', this.member.education]);
                if (this.member.occupation) items.push(['职业', this.member.occupation]);
                this.infoSection('🎓 学历职业', items);
              }

              Blank().height(30)
            }.width('100%')
          }
          .layoutWeight(1).scrollBar(BarState.Off).backgroundColor('#F5F5F5')
        }
      }
    }
    .width('100%').height('100%')
  }

  @Builder inputLabel(text: string) {
    Text(text).fontSize(12).fontColor(ThemeColors.textSecondary).margin({ bottom: 6, top: 10 })
  }

  @Builder infoSection(title: string, items: string[][]) {
    Column() {
      Text(title)
        .fontSize(15).fontWeight(FontWeight.Bold).fontColor('#303133').margin({ bottom: 8 })
      ForEach(items, (item: string[]) => {
        Row() {
          Text(item[0]).fontSize(13).fontColor(ThemeColors.textSecondary).width(80)
          Text(item[1]).fontSize(13).fontColor('#303133').layoutWeight(1)
        }
        .width('100%').padding({ top: 8, bottom: 8 })
        .border({ width: { bottom: 1 }, color: '#F5F7FA' })
      })
    }
    .width('100%').padding(16).backgroundColor(Color.White).borderRadius(10)
    .margin({ top: 12, left: 16, right: 16 })
  }

  // Chinese rank helper
  toChineseRank(n: number): string {
    const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    if (n <= 10) return map[n];
    return String(n);
  }
}
