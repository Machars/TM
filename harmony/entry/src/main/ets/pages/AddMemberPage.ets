import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyMember, AddMemberRequest, GenerationPrediction } from '../data/Models';
import { ThemeColors, generationOrderToLabel } from '../data/Constants';

@Entry
@Component
struct AddMemberPage {
  @State mode: string = 'create'; // 'create' | 'link'
  @State submitting: boolean = false;
  @State familyId: number = 0;
  @State members: FamilyMember[] = [];

  // 表单字段
  @State real_name: string = '';
  @State gender: string = 'male';
  @State generation: string = '';
  @State parent_id: number | null = null;
  @State style_name: string = '';
  @State sibling_rank: number = 0;
  @State lineage_status: string = 'main';
  @State birth_date: string = '';
  @State death_date: string = '';
  @State education: string = '';
  @State occupation: string = '';
  @State spouse_name: string = '';
  @State phone: string = '';
  @State wechat: string = '';
  @State qq: string = '';
  @State address: string = '';

  // 字辈推算
  @State predictedChar: string = '';
  @State predictedLabel: string = '';

  // 校验
  @State nameError: string = '';
  @State genderError: string = '';

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    if (params && params['members']) {
      this.members = params['members'] as FamilyMember[];
    }
  }

  get parentOptions(): FamilyMember[] {
    return this.members.filter(m => m.lineage_status !== 'married_out');
  }

  onParentChange(pid: number | null): void {
    this.parent_id = pid;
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

  validate(): boolean {
    let valid = true;
    if (this.mode === 'create' && !this.real_name.trim()) {
      this.nameError = '请输入姓名';
      valid = false;
    } else {
      this.nameError = '';
    }
    if (!this.gender) {
      this.genderError = '请选择性别';
      valid = false;
    } else {
      this.genderError = '';
    }
    return valid;
  }

  async handleSubmit(): Promise<void> {
    if (!this.validate()) return;
    this.submitting = true;
    try {
      const data: AddMemberRequest = {
        mode: this.mode as 'create' | 'link',
        real_name: this.real_name.trim(),
        gender: this.gender,
        generation: this.generation.trim() || this.predictedLabel,
        parent_id: this.parent_id,
        style_name: this.style_name.trim(),
        sibling_rank: this.sibling_rank,
        lineage_status: this.lineage_status,
        birth_date: this.birth_date.trim(),
        death_date: this.death_date.trim(),
        education: this.education.trim(),
        occupation: this.occupation.trim(),
        spouse_name: this.spouse_name.trim(),
        phone: this.phone.trim(),
        wechat: this.wechat.trim(),
        qq: this.qq.trim(),
        address: this.address.trim()
      };
      await FamilyApi.addMember(this.familyId, data);
      promptAction.showToast({ message: '添丁成功' });
      router.back();
    } catch { /* handled */ }
    this.submitting = false;
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24).height(24).fillColor(Color.White)
          .onClick(() => { router.back(); })
        Text('添丁 — 新增族人')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ left: 12 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      Scroll() {
        Column() {
          // 模式切换
          Row() {
            Button('纯族谱记录（无账号）')
              .fontSize(13).height(36)
              .backgroundColor(this.mode === 'create' ? ThemeColors.primary : '#F5F7FA')
              .fontColor(this.mode === 'create' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(8).layoutWeight(1)
              .onClick(() => { this.mode = 'create'; })
            Button('关联已有账号')
              .fontSize(13).height(36)
              .backgroundColor(this.mode === 'link' ? ThemeColors.primary : '#F5F7FA')
              .fontColor(this.mode === 'link' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(8).layoutWeight(1).margin({ left: 8 })
              .onClick(() => { this.mode = 'link'; })
          }
          .width('100%').margin({ top: 16 })

          // mode=create: 姓名
          if (this.mode === 'create') {
            this.inputLabel('姓名 *')
            TextInput({ placeholder: '族名（如：李德明）', text: this.real_name })
              .height(44).fontSize(15).backgroundColor(Color.White).borderRadius(8)
              .borderColor(this.nameError ? ThemeColors.danger : ThemeColors.borderLight).borderWidth(1)
              .onChange((v: string) => { this.real_name = v; if (this.nameError) this.nameError = ''; })
            if (this.nameError) {
              Text(this.nameError).fontSize(12).fontColor(ThemeColors.danger).margin({ top: 4 })
            }
          }

          // 性别
          this.inputLabel('性别 *')
          Row() {
            Button('男')
              .fontSize(14).height(40).layoutWeight(1)
              .backgroundColor(this.gender === 'male' ? ThemeColors.primary : '#F5F7FA')
              .fontColor(this.gender === 'male' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(8)
              .onClick(() => { this.gender = 'male'; })
            Button('女')
              .fontSize(14).height(40).layoutWeight(1).margin({ left: 8 })
              .backgroundColor(this.gender === 'female' ? ThemeColors.primary : '#F5F7FA')
              .fontColor(this.gender === 'female' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(8)
              .onClick(() => { this.gender = 'female'; })
          }
          .width('100%')
          if (this.genderError) {
            Text(this.genderError).fontSize(12).fontColor(ThemeColors.danger).margin({ top: 4 })
          }

          // 辈分/世代
          this.inputLabel('辈分/世代')
          TextInput({ placeholder: this.predictedLabel ? `自动：${this.predictedLabel}` : '如：三世、四世', text: this.generation })
            .height(44).fontSize(15).backgroundColor(Color.White).borderRadius(8)
            .borderColor(ThemeColors.borderLight).borderWidth(1)
            .onChange((v: string) => { this.generation = v; })

          // 父节点
          this.inputLabel('父节点（留空为始祖）')
          Row() {
            ForEach(this.parentOptions.slice(0, 8), (m: FamilyMember) => {
              Button(m.real_name || m.nickname || m.username || '-')
                .fontSize(12).height(32)
                .backgroundColor(this.parent_id === m.id ? ThemeColors.primary : '#F5F7FA')
                .fontColor(this.parent_id === m.id ? Color.White : ThemeColors.textSecondary)
                .borderRadius(16).margin({ right: 8, top: 4 })
                .onClick(() => {
                  this.onParentChange(this.parent_id === m.id ? null : m.id);
                })
            })
          }
          .width('100%').flexWrap(FlexWrap.Wrap)

          // 推算提示
          if (this.predictedChar || this.predictedLabel) {
            Row() {
              if (this.predictedLabel) {
                Text(`推算辈分：${this.predictedLabel}`)
                  .fontSize(12).fontColor(ThemeColors.primary)
                  .backgroundColor('#ECF5FF').padding({ left: 8, right: 8, top: 3, bottom: 3 }).borderRadius(8)
              }
            }
            .margin({ top: 8 })
          }

          Divider().margin({ top: 14, bottom: 6 })
          Text('更多信息（选填）').fontSize(13).fontColor(ThemeColors.textSecondary).margin({ bottom: 10 })

          // 字 + 排行 + 世系状态
          Row() {
            Column() {
              this.inputLabel('字')
              TextInput({ placeholder: '如：德明', text: this.style_name })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.style_name = v; })
            }.layoutWeight(1)
            Column() {
              this.inputLabel('排行')
              TextInput({ placeholder: '0', text: String(this.sibling_rank || '') })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1).type(InputType.Number)
                .onChange((v: string) => { this.sibling_rank = parseInt(v) || 0; })
            }.layoutWeight(1).margin({ left: 8 })
          }.width('100%')

          // 生辰 & 忌日
          Row() {
            Column() {
              this.inputLabel('生辰')
              TextInput({ placeholder: '如：庚子年三月', text: this.birth_date })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.birth_date = v; })
            }.layoutWeight(1)
            Column() {
              this.inputLabel('忌日')
              TextInput({ placeholder: '如：甲辰年冬月', text: this.death_date })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.death_date = v; })
            }.layoutWeight(1).margin({ left: 8 })
          }.width('100%')

          // 配偶 & 学历
          Row() {
            Column() {
              this.inputLabel('配偶姓名')
              TextInput({ placeholder: '配偶姓名', text: this.spouse_name })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.spouse_name = v; })
            }.layoutWeight(1)
            Column() {
              this.inputLabel('学历')
              TextInput({ placeholder: '学历/功名', text: this.education })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1)
                .onChange((v: string) => { this.education = v; })
            }.layoutWeight(1).margin({ left: 8 })
          }.width('100%')

          // 职业
          this.inputLabel('职业')
          TextInput({ placeholder: '职业', text: this.occupation })
            .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
            .borderColor(ThemeColors.borderLight).borderWidth(1)
            .onChange((v: string) => { this.occupation = v; })

          Divider().margin({ top: 14, bottom: 6 })
          Text('📞 联系方式（选填）').fontSize(13).fontColor(ThemeColors.textSecondary).margin({ bottom: 10 })

          // 电话 + 微信
          Row() {
            Column() {
              this.inputLabel('电话')
              TextInput({ placeholder: '电话号码', text: this.phone })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1).maxLength(20)
                .onChange((v: string) => { this.phone = v; })
            }.layoutWeight(1)
            Column() {
              this.inputLabel('微信')
              TextInput({ placeholder: '微信号', text: this.wechat })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1).maxLength(30)
                .onChange((v: string) => { this.wechat = v; })
            }.layoutWeight(1).margin({ left: 8 })
          }.width('100%')

          // QQ + 住址
          Row() {
            Column() {
              this.inputLabel('QQ')
              TextInput({ placeholder: 'QQ号', text: this.qq })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1).maxLength(20)
                .onChange((v: string) => { this.qq = v; })
            }.layoutWeight(1)
            Column() {
              this.inputLabel('住址')
              TextInput({ placeholder: '现住地址', text: this.address })
                .height(40).fontSize(14).backgroundColor(Color.White).borderRadius(8)
                .borderColor(ThemeColors.borderLight).borderWidth(1).maxLength(100)
                .onChange((v: string) => { this.address = v; })
            }.layoutWeight(1).margin({ left: 8 })
          }.width('100%')

          // 提交
          Button('确认添丁', { type: ButtonType.Capsule, stateEffect: true })
            .width('100%').height(48).fontSize(16).fontWeight(FontWeight.Medium)
            .backgroundColor(ThemeColors.primary).borderRadius(8).margin({ top: 20, bottom: 30 })
            .loading(this.submitting)
            .onClick(() => { this.handleSubmit(); })
        }
        .width('100%').padding({ left: 16, right: 16 })
      }
      .layoutWeight(1).scrollBar(BarState.Off).backgroundColor('#FDFCF8')
    }
    .width('100%').height('100%')
  }

  @Builder inputLabel(text: string) {
    Text(text).fontSize(12).fontColor(ThemeColors.textSecondary).margin({ bottom: 6, top: 8 })
  }
}
