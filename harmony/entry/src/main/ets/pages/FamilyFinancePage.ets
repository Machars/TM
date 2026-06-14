import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FinanceRecord, AddFinanceRequest, FamilyMember } from '../data/Models';
import { ThemeColors } from '../data/Constants';

/**
 * 家族财务页面
 * - 余额摘要（余额 + 收入累计 + 支出累计）
 * - 收支记录列表（分页）
 * - 新增收支记录弹窗
 */
@Entry
@Component
struct FamilyFinancePage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = true;
  @State financeList: FinanceRecord[] = [];
  @State page: number = 1;
  @State pageSize: number = 10;
  @State total: number = 0;

  // 摘要数据
  @State balance: number = 0;
  @State incomeTotal: number = 0;
  @State expenseTotal: number = 0;

  // 权限
  @State canManage: boolean = false;
  @State myMember: FamilyMember | null = null;

  // 添加弹窗
  @State showDialog: boolean = false;
  @State submitting: boolean = false;
  @State formType: string = 'income';
  @State formAmount: string = '';
  @State formCategory: string = '';
  @State formDescription: string = '';

  private familyId: number = 0;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    if (params && params['myMember']) {
      this.myMember = params['myMember'] as FamilyMember;
      this.canManage = this.myMember !== null &&
        (this.myMember.position === 'owner' || this.myMember.position === 'elder');
    }
    if (!this.familyId) {
      router.back();
      return;
    }
    this.fetchFinance();
  }

  async fetchFinance(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getFinance(this.familyId, {
        page: this.page,
        pageSize: this.pageSize
      });
      const data = res.data;
      if (data) {
        this.financeList = data.list || [];
        this.total = data.total || 0;
        this.balance = (data as Record<string, Object>)['balance'] as number || 0;
      }
      this.calcSummary();
    } catch {
      this.financeList = [];
    }
    this.loading = false;
  }

  calcSummary(): void {
    this.incomeTotal = 0;
    this.expenseTotal = 0;
    this.financeList.forEach((f: FinanceRecord) => {
      if (f.type === 'income') {
        this.incomeTotal += f.amount;
      } else {
        this.expenseTotal += f.amount;
      }
    });
  }

  prevPage(): void {
    if (this.page > 1) {
      this.page--;
      this.fetchFinance();
    }
  }

  nextPage(): void {
    if (this.page * this.pageSize < this.total) {
      this.page++;
      this.fetchFinance();
    }
  }

  openAddDialog(): void {
    this.formType = 'income';
    this.formAmount = '';
    this.formCategory = '';
    this.formDescription = '';
    this.showDialog = true;
  }

  async submitFinance(): Promise<void> {
    const amount = parseFloat(this.formAmount);
    if (isNaN(amount) || amount <= 0) {
      promptAction.showToast({ message: '请输入有效金额' });
      return;
    }
    if (!this.formCategory.trim()) {
      promptAction.showToast({ message: '请输入类别' });
      return;
    }
    this.submitting = true;
    try {
      await FamilyApi.addFinance(this.familyId, {
        type: this.formType,
        amount: amount,
        category: this.formCategory.trim(),
        description: this.formDescription.trim()
      });
      promptAction.showToast({ message: '记录成功' });
      this.showDialog = false;
      this.fetchFinance();
    } catch { /* handled */ }
    this.submitting = false;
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

        Text('💰 家族财务')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .layoutWeight(1)
          .margin({ left: 8 })

        if (this.canManage) {
          Button('+ 记录')
            .fontSize(13)
            .height(32)
            .backgroundColor('#FFFFFF33')
            .fontColor(Color.White)
            .borderRadius(16)
            .onClick(() => { this.openAddDialog(); })
        }
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      // 余额摘要卡片
      Row() {
        Column() {
          Text('家族余额')
            .fontSize(12)
            .fontColor(ThemeColors.textSecondary)
            .margin({ bottom: 4 })
          Text(`${this.balance}`)
            .fontSize(24)
            .fontWeight(FontWeight.Bold)
            .fontColor('#303133')
          Text('金币')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
        }
        .layoutWeight(1)
        .alignItems(HorizontalAlign.Center)

        Column() {
          Text(`+ ${this.incomeTotal.toFixed(0)}`)
            .fontSize(16)
            .fontWeight(FontWeight.Medium)
            .fontColor('#67C23A')
          Text('收入')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
            .margin({ top: 2 })
        }
        .layoutWeight(1)
        .alignItems(HorizontalAlign.Center)

        Column() {
          Text(`- ${this.expenseTotal.toFixed(0)}`)
            .fontSize(16)
            .fontWeight(FontWeight.Medium)
            .fontColor('#F56C6C')
          Text('支出')
            .fontSize(11)
            .fontColor(ThemeColors.textMuted)
            .margin({ top: 2 })
        }
        .layoutWeight(1)
        .alignItems(HorizontalAlign.Center)
      }
      .width('100%')
      .padding(20)
      .backgroundColor(Color.White)
      .border({ width: { bottom: 1 }, color: '#EBEEF5' })

      if (this.loading) {
        LoadingProgress()
          .width(40)
          .height(40)
          .margin({ top: 60 })
      } else if (this.financeList.length > 0) {
        // 收支列表
        Scroll() {
          Column() {
            ForEach(this.financeList, (item: FinanceRecord) => {
              Row() {
                // 类型标签
                Text(item.type === 'income' ? '💰 收入' : '💸 支出')
                  .fontSize(11)
                  .fontColor(item.type === 'income' ? '#67C23A' : '#F56C6C')
                  .padding({ left: 8, right: 8, top: 3, bottom: 3 })
                  .backgroundColor(item.type === 'income' ? '#F0F9EB' : '#FEF0F0')
                  .borderRadius(4)
                  .width(72)

                Column() {
                  if (item.category) {
                    Text(item.category)
                      .fontSize(14)
                      .fontWeight(FontWeight.Medium)
                      .fontColor('#303133')
                      .maxLines(1)
                  }
                  if (item.description) {
                    Text(item.description)
                      .fontSize(12)
                      .fontColor(ThemeColors.textSecondary)
                      .maxLines(2)
                      .margin({ top: 2 })
                  }
                  Text(item.created_at)
                    .fontSize(10)
                    .fontColor(ThemeColors.textMuted)
                    .margin({ top: 4 })
                }
                .layoutWeight(1)
                .margin({ left: 10 })
                .alignItems(HorizontalAlign.Start)

                Text(`${item.type === 'income' ? '+' : '-'}${item.amount}`)
                  .fontSize(16)
                  .fontWeight(FontWeight.Bold)
                  .fontColor(item.type === 'income' ? '#67C23A' : '#F56C6C')
              }
              .width('100%')
              .padding({ top: 14, bottom: 14 })
              .border({ width: { bottom: 1 }, color: '#F5F7FA' })
            })

            // 分页
            if (this.total > this.pageSize) {
              Row() {
                Button('< 上一页')
                  .fontSize(12)
                  .height(32)
                  .backgroundColor(this.page > 1 ? ThemeColors.primary : '#C0C4CC')
                  .fontColor(Color.White)
                  .borderRadius(4)
                  .onClick(() => { this.prevPage(); })

                Text(`${this.page} / ${Math.ceil(this.total / this.pageSize)}`)
                  .fontSize(12)
                  .fontColor(ThemeColors.textSecondary)
                  .margin({ left: 12, right: 12 })

                Button('下一页 >')
                  .fontSize(12)
                  .height(32)
                  .backgroundColor(this.page * this.pageSize < this.total ? ThemeColors.primary : '#C0C4CC')
                  .fontColor(Color.White)
                  .borderRadius(4)
                  .onClick(() => { this.nextPage(); })
              }
              .width('100%')
              .justifyContent(FlexAlign.Center)
              .padding({ top: 16, bottom: 8 })
            }

            Blank().height(20)
          }
          .width('100%')
          .padding({ left: 16, right: 16, top: 8 })
        }
        .layoutWeight(1)
        .scrollBar(BarState.Off)
        .backgroundColor('#F5F5F5')
      } else {
        Column() {
          Text('💰')
            .fontSize(48)
            .margin({ bottom: 12 })
          Text('暂无收支记录')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
        }
        .width('100%')
        .layoutWeight(1)
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#F5F5F5')
      }

      // 添加记录弹窗
      if (this.showDialog) {
        this.buildAddDialog()
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor(Color.White)
  }

  @Builder buildAddDialog() {
    Column() {
      // 遮罩
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#80000000')
    .position({ x: 0, y: 0 })
    .onClick(() => { this.showDialog = false; })

    Column() {
      // 弹窗内容
      Column() {
        Text('💸 记录收支')
          .fontSize(17)
          .fontWeight(FontWeight.Bold)
          .fontColor('#303133')
          .margin({ bottom: 16 })

        // 类型选择
        Row() {
          Text('类型')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
            .width(60)
          Row() {
            Button('💰 收入')
              .fontSize(13)
              .height(36)
              .backgroundColor(this.formType === 'income' ? ThemeColors.success : '#F5F7FA')
              .fontColor(this.formType === 'income' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(4)
              .onClick(() => { this.formType = 'income'; })
            Button('💸 支出')
              .fontSize(13)
              .height(36)
              .backgroundColor(this.formType === 'expense' ? ThemeColors.danger : '#F5F7FA')
              .fontColor(this.formType === 'expense' ? Color.White : ThemeColors.textSecondary)
              .borderRadius(4)
              .margin({ left: 10 })
              .onClick(() => { this.formType = 'expense'; })
          }
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)
        .margin({ bottom: 14 })

        // 金额
        Row() {
          Text('金额')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
            .width(60)
          TextInput({ text: this.formAmount, placeholder: '请输入金额' })
            .type(InputType.Number)
            .fontSize(14)
            .layoutWeight(1)
            .height(40)
            .borderRadius(6)
            .backgroundColor('#F5F7FA')
            .padding({ left: 12, right: 12 })
            .onChange((value: string) => { this.formAmount = value; })
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)
        .margin({ bottom: 14 })

        // 类别
        Row() {
          Text('类别')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
            .width(60)
          TextInput({ text: this.formCategory, placeholder: '如：会费、活动、捐赠' })
            .fontSize(14)
            .layoutWeight(1)
            .height(40)
            .borderRadius(6)
            .backgroundColor('#F5F7FA')
            .padding({ left: 12, right: 12 })
            .maxLength(30)
            .onChange((value: string) => { this.formCategory = value; })
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)
        .margin({ bottom: 14 })

        // 说明
        Row() {
          Text('说明')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
            .width(60)
          TextInput({ text: this.formDescription, placeholder: '备注说明...' })
            .fontSize(14)
            .layoutWeight(1)
            .height(80)
            .borderRadius(6)
            .backgroundColor('#F5F7FA')
            .padding({ left: 12, right: 12, top: 10, bottom: 10 })
            .maxLength(200)
            .onChange((value: string) => { this.formDescription = value; })
        }
        .width('100%')
        .alignItems(VerticalAlign.Start)
        .margin({ bottom: 20 })

        // 按钮
        Row() {
          Button('取消')
            .fontSize(14)
            .height(40)
            .layoutWeight(1)
            .backgroundColor('#F5F7FA')
            .fontColor(ThemeColors.textSecondary)
            .borderRadius(8)
            .onClick(() => { this.showDialog = false; })

          Button('确认')
            .fontSize(14)
            .height(40)
            .layoutWeight(1)
            .backgroundColor(ThemeColors.primary)
            .fontColor(Color.White)
            .borderRadius(8)
            .margin({ left: 12 })
            .loading(this.submitting)
            .onClick(() => { this.submitFinance(); })
        }
        .width('100%')
      }
      .width('100%')
      .padding(20)
      .backgroundColor(Color.White)
      .borderRadius({ topLeft: 16, topRight: 16 })
    }
    .width('100%')
    .position({ x: 0, y: '100%' })
    .translate({ y: -1 })
    .animation({ duration: 300, curve: Curve.EaseOut })
  }
}
