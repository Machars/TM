import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { JoinApplication } from '../data/Models';
import { ThemeColors } from '../data/Constants';

@Entry
@Component
struct FamilyApplicationsPage {
  @State loading: boolean = false;
  @State applications: JoinApplication[] = [];
  @State total: number = 0;
  @State page: number = 1;
  @State pageSize: number = 10;
  @State statusFilter: string = 'pending'; // 'pending' | 'approved' | 'rejected' | ''
  @State familyId: number = 0;

  // 详情弹窗
  @State detailVisible: boolean = false;
  @State detailApp: JoinApplication | null = null;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    this.fetchData();
  }

  async fetchData(): Promise<void> {
    this.loading = true;
    try {
      const params: Record<string, string | number | boolean> = {
        page: this.page,
        pageSize: this.pageSize
      };
      if (this.statusFilter) {
        params['status'] = this.statusFilter;
      }
      const res = await FamilyApi.getJoinApplications(this.familyId, params);
      this.applications = res.data.list || [];
      this.total = res.data.total || 0;
    } catch { /* handled */ }
    this.loading = false;
  }

  async handleApprove(app: JoinApplication, action: string): Promise<void> {
    try {
      await FamilyApi.approveJoin(this.familyId, app.id, {
        status: action as 'approved' | 'rejected'
      });
      promptAction.showToast({ message: action === 'approved' ? '已通过' : '已拒绝' });
      this.detailVisible = false;
      this.fetchData();
    } catch { /* handled */ }
  }

  viewDetail(app: JoinApplication): void {
    this.detailApp = app;
    this.detailVisible = true;
  }

  get statusColor(status: string): string {
    switch (status) {
      case 'pending': return '#E6A23C';
      case 'approved': return '#67C23A';
      case 'rejected': return '#F56C6C';
      default: return '#909399';
    }
  }

  get statusLabel(status: string): string {
    switch (status) {
      case 'pending': return '待审批';
      case 'approved': return '已通过';
      case 'rejected': return '已拒绝';
      default: return status;
    }
  }

  // 解析 detail JSON
  get parsedDetail(): Record<string, Object> | null {
    if (!this.detailApp?.detail) return null;
    try {
      return JSON.parse(this.detailApp.detail) as Record<string, Object>;
    } catch {
      return null;
    }
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24).height(24).fillColor(Color.White)
          .onClick(() => { router.back(); })
        Text('📋 入族申请')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ left: 12 })
      }
      .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      // 筛选
      Row() {
        Button('全部')
          .fontSize(12).height(30)
          .backgroundColor(this.statusFilter === '' ? ThemeColors.primary : '#F5F7FA')
          .fontColor(this.statusFilter === '' ? Color.White : ThemeColors.textSecondary).borderRadius(15)
          .onClick(() => { this.statusFilter = ''; this.page = 1; this.fetchData(); })
        Button('待审批')
          .fontSize(12).height(30).margin({ left: 8 })
          .backgroundColor(this.statusFilter === 'pending' ? '#E6A23C' : '#F5F7FA')
          .fontColor(this.statusFilter === 'pending' ? Color.White : ThemeColors.textSecondary).borderRadius(15)
          .onClick(() => { this.statusFilter = 'pending'; this.page = 1; this.fetchData(); })
        Button('已通过')
          .fontSize(12).height(30).margin({ left: 8 })
          .backgroundColor(this.statusFilter === 'approved' ? '#67C23A' : '#F5F7FA')
          .fontColor(this.statusFilter === 'approved' ? Color.White : ThemeColors.textSecondary).borderRadius(15)
          .onClick(() => { this.statusFilter = 'approved'; this.page = 1; this.fetchData(); })
        Button('已拒绝')
          .fontSize(12).height(30).margin({ left: 8 })
          .backgroundColor(this.statusFilter === 'rejected' ? '#F56C6C' : '#F5F7FA')
          .fontColor(this.statusFilter === 'rejected' ? Color.White : ThemeColors.textSecondary).borderRadius(15)
          .onClick(() => { this.statusFilter = 'rejected'; this.page = 1; this.fetchData(); })
      }
      .width('100%').padding({ left: 16, right: 16, top: 10, bottom: 6 })
      .backgroundColor('#FDFCF8')

      if (this.loading) {
        LoadingProgress().width(40).height(40).margin({ top: 60 })
      } else {
        Scroll() {
          Column() {
            ForEach(this.applications, (app: JoinApplication) => {
              Row() {
                Column() {
                  Text(app.nickname || app.username)
                    .fontSize(14).fontWeight(FontWeight.Medium).fontColor('#303133')
                  if (app.message) {
                    Text(`💬 ${app.message}`)
                      .fontSize(12).fontColor(ThemeColors.textSecondary).margin({ top: 4 }).maxLines(2)
                  }
                  Text(app.created_at)
                    .fontSize(11).fontColor(ThemeColors.textMuted).margin({ top: 3 })
                }
                .layoutWeight(1).alignItems(HorizontalAlign.Start)

                Column() {
                  Text(this.statusLabel(app.status))
                    .fontSize(11).fontColor(Color.White)
                    .padding({ left: 10, right: 10, top: 3, bottom: 3 })
                    .borderRadius(8).backgroundColor(this.statusColor(app.status))

                  if (app.status === 'pending') {
                    Row() {
                      Button('通过')
                        .fontSize(11).height(26).backgroundColor(ThemeColors.success).fontColor(Color.White).borderRadius(13)
                        .onClick(() => { this.handleApprove(app, 'approved'); })
                      Button('拒绝')
                        .fontSize(11).height(26).backgroundColor(ThemeColors.danger).fontColor(Color.White).borderRadius(13)
                        .margin({ left: 6 })
                        .onClick(() => { this.handleApprove(app, 'rejected'); })
                    }.margin({ top: 6 })
                  }

                  Button('详情')
                    .fontSize(11).height(26).backgroundColor('#F5F7FA').fontColor(ThemeColors.primary).borderRadius(13)
                    .margin({ top: 4 })
                    .onClick(() => { this.viewDetail(app); })
                }
                .alignItems(HorizontalAlign.End).margin({ left: 10 })
              }
              .width('100%').padding({ top: 12, bottom: 12 })
              .border({ width: { bottom: 1 }, color: '#F5F7FA' })
            })

            if (this.applications.length === 0) {
              Text('暂无申请记录')
                .fontSize(14).fontColor(ThemeColors.textMuted).margin({ top: 40 }).textAlign(TextAlign.Center)
                .width('100%')
            }

            // 分页
            if (this.total > this.pageSize) {
              Row() {
                Button('上一页')
                  .fontSize(12).height(32).backgroundColor(this.page <= 1 ? '#F5F7FA' : ThemeColors.bgWarm2)
                  .fontColor(this.page <= 1 ? ThemeColors.textMuted : ThemeColors.primary).borderRadius(8)
                  .enabled(this.page > 1)
                  .onClick(() => { this.page--; this.fetchData(); })
                Text(`${this.page}/${Math.ceil(this.total / this.pageSize)}`)
                  .fontSize(12).fontColor(ThemeColors.textSecondary).margin({ left: 12, right: 12 })
                Button('下一页')
                  .fontSize(12).height(32)
                  .backgroundColor(this.page * this.pageSize >= this.total ? '#F5F7FA' : ThemeColors.bgWarm2)
                  .fontColor(this.page * this.pageSize >= this.total ? ThemeColors.textMuted : ThemeColors.primary)
                  .borderRadius(8)
                  .enabled(this.page * this.pageSize < this.total)
                  .onClick(() => { this.page++; this.fetchData(); })
              }
              .width('100%').justifyContent(FlexAlign.Center).margin({ top: 16 })
            }

            Blank().height(20)
          }
          .width('100%').padding({ left: 16, right: 16, top: 8 })
        }
        .layoutWeight(1).scrollBar(BarState.Off).backgroundColor('#FDFCF8')
      }
    }
    .width('100%').height('100%')
  }
}
