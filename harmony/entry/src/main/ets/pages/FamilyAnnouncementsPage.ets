import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { Announcement, AnnouncementRequest, FamilyMember } from '../data/Models';
import { ThemeColors } from '../data/Constants';

/**
 * 家族公告页
 * - 公告列表（分页、置顶标记）
 * - 发布公告弹窗
 * - 编辑/删除公告
 */
@Entry
@Component
struct FamilyAnnouncementsPage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = true;
  @State list: Announcement[] = [];
  @State page: number = 1;
  @State pageSize: number = 10;
  @State total: number = 0;

  @State canManage: boolean = false;
  @State myMember: FamilyMember | null = null;

  // 弹窗
  @State showDialog: boolean = false;
  @State editing: boolean = false;
  @State editingId: number = 0;
  @State submitting: boolean = false;
  @State formTitle: string = '';
  @State formContent: string = '';
  @State formPinned: boolean = false;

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
    this.fetchList();
  }

  async fetchList(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getAnnouncements(this.familyId, {
        page: this.page,
        pageSize: this.pageSize
      });
      const data = res.data;
      if (data) {
        this.list = data.list || [];
        this.total = data.total || 0;
      }
    } catch {
      this.list = [];
    }
    this.loading = false;
  }

  prevPage(): void {
    if (this.page > 1) {
      this.page--;
      this.fetchList();
    }
  }

  nextPage(): void {
    if (this.page * this.pageSize < this.total) {
      this.page++;
      this.fetchList();
    }
  }

  openAddDialog(): void {
    this.editing = false;
    this.editingId = 0;
    this.formTitle = '';
    this.formContent = '';
    this.formPinned = false;
    this.showDialog = true;
  }

  openEditDialog(ann: Announcement): void {
    this.editing = true;
    this.editingId = ann.id;
    this.formTitle = ann.title;
    this.formContent = ann.content;
    this.formPinned = ann.is_pinned === 1;
    this.showDialog = true;
  }

  async submitForm(): Promise<void> {
    if (!this.formTitle.trim()) {
      promptAction.showToast({ message: '请输入标题' });
      return;
    }
    if (!this.formContent.trim()) {
      promptAction.showToast({ message: '请输入内容' });
      return;
    }
    this.submitting = true;
    try {
      if (this.editing) {
        await FamilyApi.updateAnnouncement(this.familyId, this.editingId, {
          title: this.formTitle.trim(),
          content: this.formContent.trim(),
          is_pinned: this.formPinned
        });
        promptAction.showToast({ message: '公告已更新' });
      } else {
        await FamilyApi.createAnnouncement(this.familyId, {
          title: this.formTitle.trim(),
          content: this.formContent.trim(),
          is_pinned: this.formPinned
        });
        promptAction.showToast({ message: '公告已发布' });
      }
      this.showDialog = false;
      this.fetchList();
    } catch { /* handled */ }
    this.submitting = false;
  }

  async handleDelete(id: number): Promise<void> {
    try {
      await FamilyApi.deleteAnnouncement(this.familyId, id);
      promptAction.showToast({ message: '公告已删除' });
      this.fetchList();
    } catch { /* handled */ }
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

        Text('📢 家族公告')
          .fontSize(18)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .layoutWeight(1)
          .margin({ left: 8 })

        if (this.canManage) {
          Button('+ 发布')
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

      if (this.loading) {
        LoadingProgress()
          .width(40)
          .height(40)
          .margin({ top: 60 })
      } else if (this.list.length > 0) {
        Scroll() {
          Column() {
            Text(`共 ${this.total} 条公告`)
              .fontSize(12)
              .fontColor(ThemeColors.textMuted)
              .padding({ left: 16, top: 12, bottom: 4 })

            ForEach(this.list, (ann: Announcement) => {
              Column() {
                // 头部
                Row() {
                  if (ann.is_pinned === 1) {
                    Text('📌 置顶')
                      .fontSize(10)
                      .fontColor(Color.White)
                      .padding({ left: 6, right: 6, top: 2, bottom: 2 })
                      .backgroundColor(ThemeColors.danger)
                      .borderRadius(4)
                  }
                  Text(ann.title)
                    .fontSize(15)
                    .fontWeight(FontWeight.Bold)
                    .fontColor('#303133')
                    .layoutWeight(1)
                    .margin({ left: ann.is_pinned ? 8 : 0 })
                    .maxLines(1)
                }
                .width('100%')
                .margin({ bottom: 8 })

                // 元信息
                Row() {
                  Text(ann.created_by_name || '系统')
                    .fontSize(11)
                    .fontColor(ThemeColors.textMuted)
                  Text(ann.created_at)
                    .fontSize(11)
                    .fontColor(ThemeColors.textMuted)
                    .margin({ left: 12 })
                }
                .width('100%')
                .margin({ bottom: 10 })

                // 内容
                Text(ann.content)
                  .fontSize(14)
                  .fontColor('#606266')
                  .lineHeight(22)
                  .width('100%')
                  .maxLines(10)

                // 管理操作
                if (this.canManage) {
                  Row() {
                    Button('编辑')
                      .fontSize(12)
                      .height(28)
                      .backgroundColor('#F5F7FA')
                      .fontColor(ThemeColors.primary)
                      .borderRadius(14)
                      .onClick(() => { this.openEditDialog(ann); })

                    Button('删除')
                      .fontSize(12)
                      .height(28)
                      .backgroundColor('#FEF0F0')
                      .fontColor(ThemeColors.danger)
                      .borderRadius(14)
                      .margin({ left: 8 })
                      .onClick(() => { this.handleDelete(ann.id); })
                  }
                  .width('100%')
                  .justifyContent(FlexAlign.End)
                  .margin({ top: 10 })
                  .padding({ top: 10 })
                  .border({ width: { top: 1 }, color: '#EBEEF5' })
                }
              }
              .width('100%')
              .padding(16)
              .backgroundColor(Color.White)
              .borderRadius(8)
              .margin({ left: 12, right: 12, top: 8 })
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
        }
        .layoutWeight(1)
        .scrollBar(BarState.Off)
        .backgroundColor('#F5F5F5')
      } else {
        Column() {
          Text('📢')
            .fontSize(48)
            .margin({ bottom: 12 })
          Text('暂无公告')
            .fontSize(14)
            .fontColor(ThemeColors.textSecondary)
        }
        .width('100%')
        .layoutWeight(1)
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#F5F5F5')
      }

      // 发布/编辑弹窗
      if (this.showDialog) {
        this.buildDialog()
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor(Color.White)
  }

  @Builder buildDialog() {
    Column() {
      // 遮罩
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#80000000')
    .position({ x: 0, y: 0 })
    .onClick(() => { this.showDialog = false; })

    Column() {
      Column() {
        Text(this.editing ? '编辑公告' : '📢 发布公告')
          .fontSize(17)
          .fontWeight(FontWeight.Bold)
          .fontColor('#303133')
          .margin({ bottom: 16 })

        // 标题
        Text('标题')
          .fontSize(13)
          .fontColor(ThemeColors.textSecondary)
          .margin({ bottom: 6 })
        TextInput({ text: this.formTitle, placeholder: '公告标题' })
          .fontSize(14)
          .width('100%')
          .height(40)
          .borderRadius(6)
          .backgroundColor('#F5F7FA')
          .padding({ left: 12, right: 12 })
          .maxLength(100)
          .onChange((value: string) => { this.formTitle = value; })

        // 内容
        Text('内容')
          .fontSize(13)
          .fontColor(ThemeColors.textSecondary)
          .margin({ top: 14, bottom: 6 })
        TextInput({ text: this.formContent, placeholder: '公告内容...' })
          .fontSize(14)
          .width('100%')
          .height(140)
          .borderRadius(6)
          .backgroundColor('#F5F7FA')
          .padding({ left: 12, right: 12, top: 10, bottom: 10 })
          .maxLength(2000)
          .onChange((value: string) => { this.formContent = value; })

        // 置顶开关
        Row() {
          Text('置顶')
            .fontSize(13)
            .fontColor(ThemeColors.textSecondary)
            .layoutWeight(1)
          Toggle({ type: ToggleType.Switch, isOn: this.formPinned })
            .onChange((isOn: boolean) => { this.formPinned = isOn; })
        }
        .width('100%')
        .margin({ top: 14, bottom: 20 })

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

          Button(this.editing ? '保存' : '发布')
            .fontSize(14)
            .height(40)
            .layoutWeight(1)
            .backgroundColor(ThemeColors.primary)
            .fontColor(Color.White)
            .borderRadius(8)
            .margin({ left: 12 })
            .loading(this.submitting)
            .onClick(() => { this.submitForm(); })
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
  }
}
