import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyMember, JoinApplication, OperationLog } from '../data/Models';
import { ThemeColors, positionLabel, positionColor, avatarColorById, actionLabel } from '../data/Constants';

@Component
export struct FamilyMembersTab {
  @Prop familyId: number = 0;
  @Prop myMember: FamilyMember | null = null;
  @Prop canManage: boolean = false;
  onRefresh: () => void = () => {};

  @State members: FamilyMember[] = [];
  @State applications: JoinApplication[] = [];
  @State logs: OperationLog[] = [];
  @State loading: boolean = false;
  @State showAddMember: boolean = false;

  aboutToAppear(): void {
    this.fetchAll();
  }

  async fetchAll(): Promise<void> {
    await Promise.all([
      this.fetchMembers(),
      this.fetchApplications(),
      this.fetchLogs()
    ]);
  }

  async fetchMembers(): Promise<void> {
    try {
      const res = await FamilyApi.getMembers(this.familyId);
      this.members = res.data || [];
    } catch { /* handled */ }
  }

  async fetchApplications(): Promise<void> {
    if (!this.canManage) return;
    try {
      const res = await FamilyApi.getJoinApplications(this.familyId, { page: 1, pageSize: 50 });
      const list = res.data?.list || [];
      this.applications = list.filter((a: JoinApplication) => a.status === 'pending');
    } catch { /* handled */ }
  }

  async fetchLogs(): Promise<void> {
    try {
      const res = await FamilyApi.getLogs(this.familyId, { page: 1, pageSize: 20 });
      this.logs = res.data?.list || [];
    } catch { /* handled */ }
  }

  // ========== 成员操作 ==========

  async handleKick(member: FamilyMember): Promise<void> {
    try {
      await FamilyApi.kickMember(this.familyId, member.user_id || 0);
      promptAction.showToast({ message: '已踢出成员' });
      this.fetchMembers();
      this.onRefresh();
    } catch { /* handled */ }
  }

  async handleSetPosition(member: FamilyMember, position: string): Promise<void> {
    try {
      await FamilyApi.setPosition(this.familyId, member.user_id || 0, { position });
      promptAction.showToast({ message: '身份调整成功' });
      this.fetchMembers();
    } catch { /* handled */ }
  }

  async handleTransferOwner(member: FamilyMember): Promise<void> {
    try {
      await FamilyApi.transferOwner(this.familyId, member.user_id || 0);
      promptAction.showToast({ message: '族长转让成功' });
      this.fetchMembers();
      this.onRefresh();
    } catch { /* handled */ }
  }

  async handleApprove(app: JoinApplication, action: string): Promise<void> {
    try {
      await FamilyApi.approveJoin(this.familyId, app.id, {
        status: action as 'approved' | 'rejected'
      });
      promptAction.showToast({ message: action === 'approved' ? '已通过' : '已拒绝' });
      this.fetchApplications();
      this.fetchMembers();
      this.onRefresh();
    } catch { /* handled */ }
  }

  goAddMember(): void {
    router.pushUrl({
      url: 'pages/AddMemberPage',
      params: { familyId: this.familyId, members: this.members } as Record<string, Object>
    });
  }

  goInvite(): void {
    router.pushUrl({
      url: 'pages/InvitePage',
      params: { familyId: this.familyId } as Record<string, Object>
    });
  }

  goMemberProfile(member: FamilyMember): void {
    router.pushUrl({
      url: 'pages/MemberProfilePage',
      params: {
        familyId: this.familyId,
        memberId: member.id,
        userId: member.user_id || 0,
        canEdit: this.myMember?.position === 'owner' ||
          (this.myMember?.user_id === member.user_id)
      } as Record<string, Object>
    });
  }

  build() {
    Scroll() {
      Column() {
        // 操作栏
        if (this.canManage) {
          Row() {
            Text(`当前 ${this.members.length} 位族人`)
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
              .layoutWeight(1)

            Button('+ 添丁')
              .fontSize(13)
              .height(32)
              .backgroundColor(ThemeColors.primary)
              .borderRadius(16)
              .onClick(() => { this.goAddMember(); })

            Button('🔗 邀请')
              .fontSize(13)
              .height(32)
              .backgroundColor(ThemeColors.success)
              .borderRadius(16)
              .margin({ left: 8 })
              .onClick(() => { this.goInvite(); })
          }
          .width('100%')
          .padding({ left: 12, right: 12, top: 10, bottom: 10 })
        }

        // 成员卡片列表
        if (this.members.length > 0) {
          ForEach(this.members, (m: FamilyMember) => {
            Column() {
              Row() {
                // 头像
                Column() {
                  Text((m.real_name || m.nickname || m.username || '?')[0])
                    .fontSize(20)
                    .fontColor(Color.White)
                    .fontWeight(FontWeight.Bold)
                }
                .width(48)
                .height(48)
                .borderRadius(24)
                .backgroundColor(avatarColorById(m.user_id || m.id))
                .justifyContent(FlexAlign.Center)

                // 信息区
                Column() {
                  Row() {
                    if (m.real_name) {
                      Text(m.real_name)
                        .fontSize(15)
                        .fontColor('#8B5E3C')
                        .fontWeight(FontWeight.Medium)
                    }
                    Text(m.nickname || m.username)
                      .fontSize(m.real_name ? 12 : 15)
                      .fontColor(m.real_name ? ThemeColors.textSecondary : '#303133')
                      .margin({ left: m.real_name ? 4 : 0 })

                    Text(positionLabel(m.position))
                      .fontSize(10)
                      .fontColor(Color.White)
                      .padding({ left: 6, right: 6, top: 2, bottom: 2 })
                      .borderRadius(8)
                      .backgroundColor(positionColor(m.position))
                      .margin({ left: 6 })
                  }

                  // 元数据标签
                  Row() {
                    if (m.generation) {
                      Text(`📜 ${m.generation}`)
                        .fontSize(11)
                        .fontColor(ThemeColors.textSecondary)
                        .backgroundColor('#F5F7FA')
                        .padding({ left: 6, right: 6, top: 1, bottom: 1 })
                        .borderRadius(4)
                    }
                    if (m.education) {
                      Text(`🎓 ${m.education}`)
                        .fontSize(11)
                        .fontColor(ThemeColors.textSecondary)
                        .backgroundColor('#F5F7FA')
                        .padding({ left: 6, right: 6, top: 1, bottom: 1 })
                        .borderRadius(4)
                        .margin({ left: 4 })
                    }
                    if (m.occupation) {
                      Text(`💼 ${m.occupation}`)
                        .fontSize(11)
                        .fontColor(ThemeColors.textSecondary)
                        .backgroundColor('#F5F7FA')
                        .padding({ left: 6, right: 6, top: 1, bottom: 1 })
                        .borderRadius(4)
                        .margin({ left: 4 })
                    }
                  }
                  .margin({ top: 4 })

                  Text(`加入于 ${m.joined_at}`)
                    .fontSize(11)
                    .fontColor(ThemeColors.textMuted)
                    .margin({ top: 2 })
                }
                .layoutWeight(1)
                .margin({ left: 12 })
                .alignItems(HorizontalAlign.Start)

                // 操作按钮
                Column() {
                  Button('📋 档案')
                    .fontSize(12)
                    .height(28)
                    .backgroundColor('#F5F7FA')
                    .fontColor(ThemeColors.primary)
                    .borderRadius(14)
                    .onClick(() => { this.goMemberProfile(m); })
                }
              }
              .width('100%')
              .alignItems(VerticalAlign.Center)

              // 管理操作（族长可见）
              if (this.canManage && this.myMember &&
                this.myMember.position === 'owner' && m.position !== 'owner') {
                Row() {
                  if (m.position !== 'elder') {
                    Button('🌟 任长老')
                      .fontSize(11)
                      .height(26)
                      .backgroundColor('#FDF6EC')
                      .fontColor('#E6A23C')
                      .onClick(() => { this.handleSetPosition(m, 'elder'); })
                  } else {
                    Button('👤 取消长老')
                      .fontSize(11)
                      .height(26)
                      .backgroundColor('#F5F7FA')
                      .fontColor(ThemeColors.textSecondary)
                      .onClick(() => { this.handleSetPosition(m, 'member'); })
                  }
                  Button('👑 转让')
                    .fontSize(11)
                    .height(26)
                    .backgroundColor('#FDF6EC')
                    .fontColor('#8B5E3C')
                    .margin({ left: 6 })
                    .onClick(() => { this.handleTransferOwner(m); })
                  Button('🚫 踢出')
                    .fontSize(11)
                    .height(26)
                    .backgroundColor('#FEF0F0')
                    .fontColor(ThemeColors.danger)
                    .margin({ left: 6 })
                    .onClick(() => { this.handleKick(m); })
                }
                .margin({ top: 10 })
              }
            }
            .width('100%')
            .padding(14)
            .backgroundColor(Color.White)
            .borderRadius(10)
            .margin({ top: 8, left: 12, right: 12 })
          })
        } else {
          Column() {
            Text('暂无族人')
              .fontSize(14)
              .fontColor(ThemeColors.textMuted)
              .margin({ top: 40, bottom: 8 })
            Text('族长可通过"添丁"或"邀请"加入族人')
              .fontSize(12)
              .fontColor(ThemeColors.textMuted)
          }
          .width('100%')
        }

        // 加入申请列表
        if (this.canManage && this.applications.length > 0) {
          Column() {
            Text(`📝 加入申请 (${this.applications.length})`)
              .fontSize(15)
              .fontWeight(FontWeight.Bold)
              .fontColor('#303133')
              .margin({ bottom: 10 })

            ForEach(this.applications, (app: JoinApplication) => {
              Row() {
                Column() {
                  Text(app.nickname || app.username)
                    .fontSize(14)
                    .fontWeight(FontWeight.Medium)
                    .fontColor('#303133')
                  if (app.message) {
                    Text(`💬 ${app.message}`)
                      .fontSize(12)
                      .fontColor(ThemeColors.textSecondary)
                      .margin({ top: 4 })
                      .maxLines(2)
                  }
                  Text(app.created_at)
                    .fontSize(11)
                    .fontColor(ThemeColors.textMuted)
                    .margin({ top: 2 })
                }
                .layoutWeight(1)
                .alignItems(HorizontalAlign.Start)

                Button('通过')
                  .fontSize(12)
                  .height(30)
                  .backgroundColor(ThemeColors.success)
                  .fontColor(Color.White)
                  .borderRadius(15)
                  .onClick(() => { this.handleApprove(app, 'approved'); })

                Button('拒绝')
                  .fontSize(12)
                  .height(30)
                  .backgroundColor(ThemeColors.danger)
                  .fontColor(Color.White)
                  .borderRadius(15)
                  .margin({ left: 8 })
                  .onClick(() => { this.handleApprove(app, 'rejected'); })
              }
              .width('100%')
              .padding({ top: 10, bottom: 10 })
              .border({ width: { bottom: 1 }, color: '#EBEEF5' })
            })
          }
          .width('100%')
          .padding(14)
          .backgroundColor(Color.White)
          .borderRadius(10)
          .margin({ top: 12, left: 12, right: 12 })
        }

        // 操作日志时间线
        if (this.logs.length > 0) {
          Column() {
            Text('📋 最近动态')
              .fontSize(15)
              .fontWeight(FontWeight.Bold)
              .fontColor('#303133')
              .margin({ bottom: 10 })

            ForEach(this.logs.slice(0, 10), (log: OperationLog) => {
              Row() {
                Column() {
                  Text(log.created_at)
                    .fontSize(10)
                    .fontColor(ThemeColors.textMuted)
                }
                .width(80)
                .alignItems(HorizontalAlign.Start)

                Column() {
                  Text(log.detail || actionLabel(log.action))
                    .fontSize(13)
                    .fontColor('#303133')
                    .maxLines(2)
                }
                .layoutWeight(1)
                .margin({ left: 10 })
                .alignItems(HorizontalAlign.Start)
              }
              .width('100%')
              .padding({ top: 8, bottom: 8 })
              .border({ width: { bottom: 1 }, color: '#F5F7FA' })
            })
          }
          .width('100%')
          .padding(14)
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
}
