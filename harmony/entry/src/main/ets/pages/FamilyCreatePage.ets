import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { ThemeColors } from '../data/Constants';

@Entry
@Component
struct FamilyCreatePage {
  @State submitting: boolean = false;

  // 必填
  @State name: string = '';
  @State code: string = '';
  // 选填
  @State surname: string = '';
  @State region: string = '';
  @State hall_name: string = '';
  @State ancestral_home: string = '';
  @State generation_poem: string = '';
  @State founding_ancestor: string = '';
  @State migrated_from: string = '';
  @State migration_time: string = '';
  @State branch_name: string = '';
  @State description: string = '';

  // 校验错误
  @State nameError: string = '';
  @State codeError: string = '';

  validate(): boolean {
    let valid = true;
    if (!this.name.trim()) {
      this.nameError = '请输入家族名称';
      valid = false;
    } else if (this.name.trim().length < 2) {
      this.nameError = '名称至少2个字符';
      valid = false;
    } else {
      this.nameError = '';
    }

    if (!this.code.trim()) {
      this.codeError = '请输入唯一标识';
      valid = false;
    } else if (!/^[a-zA-Z][a-zA-Z0-9_]{2,29}$/.test(this.code.trim())) {
      this.codeError = '以字母开头，3-30位字母数字下划线';
      valid = false;
    } else {
      this.codeError = '';
    }

    return valid;
  }

  async handleCreate(): Promise<void> {
    if (!this.validate()) {
      return;
    }
    this.submitting = true;
    try {
      await FamilyApi.create({
        name: this.name.trim(),
        code: this.code.trim(),
        surname: this.surname.trim(),
        region: this.region.trim(),
        hall_name: this.hall_name.trim(),
        ancestral_home: this.ancestral_home.trim(),
        generation_poem: this.generation_poem.trim(),
        founding_ancestor: this.founding_ancestor.trim(),
        migrated_from: this.migrated_from.trim(),
        migration_time: this.migration_time.trim(),
        branch_name: this.branch_name.trim(),
        description: this.description.trim()
      });
      promptAction.showToast({ message: '家族创建成功！你已成为族长' });
      router.back();
    } catch {
      // toast handled by HttpClient
    }
    this.submitting = false;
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

        Text('创建家族')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .margin({ left: 12 })
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      Scroll() {
        Column() {
          // 标题
          Text('🏰 创建家族')
            .fontSize(22)
            .fontWeight(FontWeight.Bold)
            .fontColor(ThemeColors.textWarm)
            .margin({ top: 24, bottom: 4 })

          Text('填写基本信息，即刻创建属于你的家族')
            .fontSize(13)
            .fontColor(ThemeColors.textSecondary)
            .margin({ bottom: 24 })

          // ------ 必填字段 ------
          Text('必填信息')
            .fontSize(14)
            .fontWeight(FontWeight.Medium)
            .fontColor(ThemeColors.textWarm)
            .margin({ bottom: 12 })

          // 家族名称
          this.inputLabel('家族名称 *')
          TextInput({ placeholder: '如：李氏·陇西堂', text: this.name })
            .height(44)
            .fontSize(15)
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(this.nameError ? ThemeColors.danger : ThemeColors.borderLight)
            .borderWidth(1)
            .maxLength(30)
            .onChange((value: string) => {
              this.name = value;
              if (this.nameError) {
                this.nameError = '';
              }
            })
          if (this.nameError) {
            Text(this.nameError)
              .fontSize(12)
              .fontColor(ThemeColors.danger)
              .margin({ top: 4 })
          }

          // 唯一标识
          this.inputLabel('唯一标识 *')
          TextInput({ placeholder: '英文字母和数字，如：lee-longxi', text: this.code })
            .height(44)
            .fontSize(15)
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(this.codeError ? ThemeColors.danger : ThemeColors.borderLight)
            .borderWidth(1)
            .maxLength(30)
            .onChange((value: string) => {
              this.code = value;
              if (this.codeError) {
                this.codeError = '';
              }
            })
          Text('标识将作为家族的唯一识别码，创建后不可修改')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
            .margin({ top: 4, bottom: 4 })
          if (this.codeError) {
            Text(this.codeError)
              .fontSize(12)
              .fontColor(ThemeColors.danger)
              .margin({ bottom: 4 })
          }

          // ------ 选填字段 ------
          Text('选填信息')
            .fontSize(14)
            .fontWeight(FontWeight.Medium)
            .fontColor(ThemeColors.textWarm)
            .margin({ top: 20, bottom: 12 })

          // 姓氏 & 地区
          Row() {
            Column() {
              this.inputLabel('家族姓氏')
              TextInput({ placeholder: '如：李', text: this.surname })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(10)
                .onChange((value: string) => { this.surname = value; })
            }
            .layoutWeight(1)

            Column() {
              this.inputLabel('所在地区')
              TextInput({ placeholder: '如：广东梅州', text: this.region })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(30)
                .onChange((value: string) => { this.region = value; })
            }
            .layoutWeight(1)
            .margin({ left: 10 })
          }
          .width('100%')
          .margin({ bottom: 12 })

          // 宗族渊源分割线
          Divider()
            .margin({ top: 16, bottom: 8 })
          Text('🏛️ 宗族渊源（选填，可在家族设置中补充）')
            .fontSize(13)
            .fontColor(ThemeColors.textSecondary)
            .margin({ bottom: 12 })

          // 堂号 & 郡望
          Row() {
            Column() {
              this.inputLabel('堂号')
              TextInput({ placeholder: '如：陇西堂', text: this.hall_name })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(20)
                .onChange((value: string) => { this.hall_name = value; })
            }
            .layoutWeight(1)

            Column() {
              this.inputLabel('郡望')
              TextInput({ placeholder: '如：陇西郡', text: this.ancestral_home })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(20)
                .onChange((value: string) => { this.ancestral_home = value; })
            }
            .layoutWeight(1)
            .margin({ left: 10 })
          }
          .width('100%')
          .margin({ bottom: 10 })

          // 房系分支 & 始迁祖
          Row() {
            Column() {
              this.inputLabel('房系分支')
              TextInput({ placeholder: '如：长房', text: this.branch_name })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(20)
                .onChange((value: string) => { this.branch_name = value; })
            }
            .layoutWeight(1)

            Column() {
              this.inputLabel('始迁祖')
              TextInput({ placeholder: '始迁祖姓名', text: this.founding_ancestor })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(30)
                .onChange((value: string) => { this.founding_ancestor = value; })
            }
            .layoutWeight(1)
            .margin({ left: 10 })
          }
          .width('100%')
          .margin({ bottom: 10 })

          // 迁出地 & 迁入时间
          Row() {
            Column() {
              this.inputLabel('迁出地')
              TextInput({ placeholder: '如：福建莆田', text: this.migrated_from })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(30)
                .onChange((value: string) => { this.migrated_from = value; })
            }
            .layoutWeight(1)

            Column() {
              this.inputLabel('迁入时间')
              TextInput({ placeholder: '如：南宋绍兴年间', text: this.migration_time })
                .height(44)
                .fontSize(15)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .borderColor(ThemeColors.borderLight)
                .borderWidth(1)
                .maxLength(30)
                .onChange((value: string) => { this.migration_time = value; })
            }
            .layoutWeight(1)
            .margin({ left: 10 })
          }
          .width('100%')
          .margin({ bottom: 10 })

          // 字辈谱
          this.inputLabel('字辈谱')
          TextArea({ placeholder: '如：德永昌盛 仁义礼智 信守家邦...', text: this.generation_poem })
            .height(72)
            .fontSize(15)
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(ThemeColors.borderLight)
            .borderWidth(1)
            .maxLength(500)
            .onChange((value: string) => { this.generation_poem = value; })
          Text('家族辈分排行诗，每代取一字为名')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
            .margin({ top: 4 })

          // 简介
          this.inputLabel('简介')
          TextArea({ placeholder: '简要介绍你的家族...', text: this.description })
            .height(72)
            .fontSize(15)
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(ThemeColors.borderLight)
            .borderWidth(1)
            .maxLength(200)
            .onChange((value: string) => { this.description = value; })

          Divider()
            .margin({ top: 20, bottom: 16 })

          // 提交按钮
          Button('🎉 立即创建', { type: ButtonType.Capsule, stateEffect: true })
            .width('100%')
            .height(48)
            .fontSize(16)
            .fontWeight(FontWeight.Medium)
            .backgroundColor(ThemeColors.primary)
            .borderRadius(8)
            .loading(this.submitting)
            .onClick(() => {
              this.handleCreate();
            })

          // 提示
          Row() {
            Text('💡 ')
              .fontSize(13)
            Text('创建后你将自动成为')
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
            Text('族长')
              .fontSize(13)
              .fontWeight(FontWeight.Bold)
              .fontColor(ThemeColors.textWarm)
            Text('，可在家族设置中完善族谱信息')
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
          }
          .margin({ top: 16, bottom: 30 })
        }
        .width('100%')
        .padding({ left: 16, right: 16 })
        .backgroundColor('#FDFCF8')
      }
      .layoutWeight(1)
      .scrollBar(BarState.Off)
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#FDFCF8')
  }

  @Builder inputLabel(text: string) {
    Text(text)
      .fontSize(12)
      .fontColor(ThemeColors.textSecondary)
      .margin({ bottom: 6, top: 8 })
  }
}
