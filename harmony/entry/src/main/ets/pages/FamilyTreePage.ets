import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyInfo, FamilyMember } from '../data/Models';
import { ThemeColors, positionLabel, positionColor, avatarColorById, lineageStatusLabel } from '../data/Constants';

/**
 * 族谱树页面
 * - 递归节点渲染
 * - PanGesture 拖动平移 + PinchGesture 双指缩放
 * - 全屏模式
 * - 展开/收起控制
 */
@Entry
@Component
struct FamilyTreePage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State family: FamilyInfo | null = null;
  @State members: FamilyMember[] = [];
  @State loading: boolean = true;
  @State isFullscreen: boolean = false;
  @State totalCount: number = 0;

  // 展开状态映射: memberId -> boolean
  @State expandMap: Record<number, boolean> = {};

  // 手势状态
  @State panX: number = 0;
  @State panY: number = 0;
  @State scaleValue: number = 1;
  @State scaleText: string = '100%';

  private familyId: number = 0;

  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params && params['familyId']) {
      this.familyId = params['familyId'] as number;
    }
    if (params && params['family']) {
      this.family = params['family'] as FamilyInfo;
    }
    if (!this.familyId) {
      router.back();
      return;
    }
    this.loadMembers();
  }

  async loadMembers(): Promise<void> {
    this.loading = true;
    try {
      // 优先用传入的 family.members（游客路径）
      if (this.family && (this.family as Record<string, Object>)['members']) {
        const cachedMembers = (this.family as Record<string, Object>)['members'] as FamilyMember[];
        if (cachedMembers && cachedMembers.length > 0) {
          this.members = cachedMembers;
          this.totalCount = cachedMembers.length;
          this.initExpand();
          this.loading = false;
          return;
        }
      }
      if (!this.isLoggedIn) {
        this.loading = false;
        return;
      }
      const res = await FamilyApi.getMembers(this.familyId);
      this.members = res.data || [];
      this.totalCount = this.members.length;
      this.initExpand();
    } catch {
      this.members = [];
    }
    this.loading = false;
  }

  // 初始化展开状态：有子节点的默认展开
  initExpand(): void {
    const newMap: Record<number, boolean> = {};
    this.members.forEach((m: FamilyMember) => {
      const hasKids = this.members.some((c: FamilyMember) => c.parent_id === m.id);
      if (hasKids) {
        newMap[m.id] = true;
      }
    });
    this.expandMap = newMap;
  }

  // 根节点（没有 parent_id 或 generation === '始祖'）
  get rootNodes(): FamilyMember[] {
    return this.members.filter((m: FamilyMember) =>
      !m.parent_id || m.generation === '始祖'
    );
  }

  // 获取某节点的子节点
  getChildren(nodeId: number): FamilyMember[] {
    return this.members.filter((m: FamilyMember) => m.parent_id === nodeId);
  }

  // 是否有子节点
  hasChildren(nodeId: number): boolean {
    return this.members.some((m: FamilyMember) => m.parent_id === nodeId);
  }

  // 切换展开
  toggleExpand(nodeId: number): void {
    const newMap: Record<number, boolean> = {};
    // 复制现有映射
    const keys = Object.keys(this.expandMap);
    for (let i = 0; i < keys.length; i++) {
      const k = parseInt(keys[i]);
      newMap[k] = this.expandMap[k];
    }
    if (newMap[nodeId] !== undefined) {
      newMap[nodeId] = !newMap[nodeId];
    } else {
      newMap[nodeId] = false;
    }
    this.expandMap = newMap;
  }

  isExpanded(nodeId: number): boolean {
    return this.expandMap[nodeId] === true;
  }

  // 全部展开
  expandAll(): void {
    const newMap: Record<number, boolean> = {};
    this.members.forEach((m: FamilyMember) => {
      newMap[m.id] = true;
    });
    this.expandMap = newMap;
  }

  // 全部收起
  collapseAll(): void {
    const newMap: Record<number, boolean> = {};
    this.members.forEach((m: FamilyMember) => {
      newMap[m.id] = false;
    });
    this.expandMap = newMap;
  }

  // 全屏切换
  toggleFullscreen(): void {
    this.isFullscreen = !this.isFullscreen;
    if (this.isFullscreen) {
      this.panX = 0;
      this.panY = 0;
      this.scaleValue = 1;
      this.scaleText = '100%';
    } else {
      this.panX = 0;
      this.panY = 0;
      this.scaleValue = 1;
      this.scaleText = '100%';
    }
  }

  // 缩放文本更新
  updateScaleText(s: number): void {
    this.scaleText = Math.round(s * 100) + '%';
  }

  // 查看成员详情
  goMemberProfile(member: FamilyMember): void {
    router.pushUrl({
      url: 'pages/MemberProfilePage',
      params: {
        familyId: this.familyId,
        memberId: member.id,
        userId: member.user_id || 0,
        canEdit: false
      } as Record<string, Object>
    });
  }

  build() {
    if (this.isFullscreen) {
      // 全屏模式
      Stack() {
        Column() {
          this.buildToolbar();
          this.buildTreeArea();
        }
        .width('100%')
        .height('100%')
        .backgroundColor(ThemeColors.bgWarm)
      }
      .width('100%')
      .height('100%')
    } else {
      // 普通模式
      Column() {
        this.buildToolbar();
        this.buildTreeArea();
      }
      .width('100%')
      .height('100%')
      .backgroundColor(ThemeColors.bgWarm)
    }
  }

  @Builder buildToolbar() {
    Row() {
      // 返回按钮
      Image($r('sys.media.ohos_ic_public_back'))
        .width(24)
        .height(24)
        .fillColor(ThemeColors.textWarm)
        .onClick(() => {
          if (this.isFullscreen) {
            this.toggleFullscreen();
          } else {
            router.back();
          }
        })

      Text('🌳 族谱树')
        .fontSize(17)
        .fontWeight(FontWeight.Bold)
        .fontColor(ThemeColors.textWarm)
        .margin({ left: 8 })
        .layoutWeight(1)

      // 人数标签
      Text(`${this.totalCount} 人`)
        .fontSize(11)
        .fontColor(ThemeColors.textSecondary)
        .backgroundColor('#F5F7FA')
        .padding({ left: 8, right: 8, top: 3, bottom: 3 })
        .borderRadius(10)
        .margin({ right: 8 })

      // 操作按钮
      if (this.rootNodes.length > 0) {
        Button('展开')
          .fontSize(11)
          .height(28)
          .backgroundColor('#F5F7FA')
          .fontColor(ThemeColors.primary)
          .borderRadius(14)
          .onClick(() => { this.expandAll(); })

        Button('收起')
          .fontSize(11)
          .height(28)
          .backgroundColor('#F5F7FA')
          .fontColor(ThemeColors.textSecondary)
          .borderRadius(14)
          .margin({ left: 4 })
          .onClick(() => { this.collapseAll(); })

        Button('全屏')
          .fontSize(11)
          .height(28)
          .backgroundColor('#FDF6EC')
          .fontColor('#E6A23C')
          .borderRadius(14)
          .margin({ left: 4 })
          .onClick(() => { this.toggleFullscreen(); })
      }
    }
    .width('100%')
    .padding({ left: 12, right: 12, top: 8, bottom: 8 })
    .backgroundColor(Color.White)
    .border({ width: { bottom: 1 }, color: '#EBEEF5' })
  }

  @Builder buildTreeArea() {
    if (this.loading) {
      Column() {
        LoadingProgress()
          .width(40)
          .height(40)
        Text('加载族谱...')
          .fontSize(13)
          .fontColor(ThemeColors.textSecondary)
          .margin({ top: 12 })
      }
      .width('100%')
      .layoutWeight(1)
      .justifyContent(FlexAlign.Center)
      .backgroundColor(this.isFullscreen ?
        'linear-gradient(180deg, #FDFCF8 0%, #F9F5EB 100%)' : '#F9F5EB')
    } else if (this.rootNodes.length > 0) {
      // 有根节点：显示树
      Column() {
        // 全屏提示栏
        if (this.isFullscreen) {
          Row() {
            Text('🖱️ 拖动平移 · 双指缩放 · 点击节点展开')
              .fontSize(12)
              .fontColor('#B8945C')
              .layoutWeight(1)

            Text(this.scaleText)
              .fontSize(12)
              .fontColor(ThemeColors.textSecondary)
              .margin({ right: 8 })

            Button('✕ 退出')
              .fontSize(11)
              .height(26)
              .backgroundColor('#FEF0F0')
              .fontColor(ThemeColors.danger)
              .borderRadius(13)
              .onClick(() => { this.toggleFullscreen(); })
          }
          .width('100%')
          .padding({ left: 12, right: 12, top: 6, bottom: 6 })
          .backgroundColor('#FEF9E7')
          .border({ width: { bottom: 1 }, color: '#F0E4C8' })
        }

        // 树画布
        Scroll() {
          Scroll() {
            Row() {
              ForEach(this.rootNodes, (root: FamilyMember) => {
                Column() {
                  this.TreeNodeBuilder(root, true, new Set<number>())
                }
                .alignItems(HorizontalAlign.Center)
                .margin({ left: 16, right: 16 })
              }, (root: FamilyMember) => root.id.toString())
            }
            .alignItems(VerticalAlign.Top)
            .padding({ top: 24, bottom: 24, left: 24, right: 24 })
            .scale({ x: this.scaleValue, y: this.scaleValue })
            .translate({ x: this.panX, y: this.panY })
          }
          .width('100%')
          .layoutWeight(1)
          .scrollable(ScrollDirection.Horizontal)
          .scrollBar(BarState.Off)
        }
        .width('100%')
        .layoutWeight(1)
        .scrollable(ScrollDirection.Vertical)
        .scrollBar(BarState.Off)
        .backgroundColor(this.isFullscreen ?
          'linear-gradient(180deg, #FDFCF8 0%, #F9F5EB 100%)' : '#F9F5EB')

        // 图例
        this.buildLegend()
      }
      .width('100%')
      .layoutWeight(1)
      .gesture(
        GestureGroup(GestureMode.Parallel,
          PanGesture({ fingers: 1, distance: 10 })
            .onActionUpdate((event: GestureEvent) => {
              this.panX += event.offsetX;
              this.panY += event.offsetY;
            }),
          PinchGesture({ fingers: 2, distance: 20 })
            .onActionUpdate((event: GestureEvent) => {
              let newScale = this.scaleValue * event.scale;
              newScale = Math.min(3, Math.max(0.3, newScale));
              this.scaleValue = newScale;
              this.updateScaleText(newScale);
            })
        )
      )
    } else if (this.members.length > 0) {
      // 有成员但无根节点
      Column() {
        Text('📋')
          .fontSize(48)
          .margin({ bottom: 12 })
        Text('尚未构建族谱树')
          .fontSize(15)
          .fontColor(ThemeColors.textSecondary)
        Text('请为成员设置父节点和世代信息')
          .fontSize(12)
          .fontColor(ThemeColors.textMuted)
          .margin({ top: 6 })
      }
      .width('100%')
      .layoutWeight(1)
      .justifyContent(FlexAlign.Center)
      .backgroundColor('#F9F5EB')
    } else {
      // 空状态
      Column() {
        Text('🌳')
          .fontSize(48)
          .margin({ bottom: 12 })
        Text('暂无家族成员')
          .fontSize(15)
          .fontColor(ThemeColors.textSecondary)
      }
      .width('100%')
      .layoutWeight(1)
      .justifyContent(FlexAlign.Center)
      .backgroundColor('#F9F5EB')
    }
  }

  // ========== 图例 ==========
  @Builder buildLegend() {
    Row() {
      Row() {
        Circle({ width: 8, height: 8 })
          .fill('#409EFF')
        Text('男')
          .fontSize(11)
          .fontColor(ThemeColors.textMuted)
          .margin({ left: 4 })
      }
      .margin({ right: 12 })

      Row() {
        Circle({ width: 8, height: 8 })
          .fill('#F56C6C')
        Text('女')
          .fontSize(11)
          .fontColor(ThemeColors.textMuted)
          .margin({ left: 4 })
      }
      .margin({ right: 12 })

      Row() {
        Circle({ width: 8, height: 8 })
          .fill('#E6A23C')
        Text('族长')
          .fontSize(11)
          .fontColor(ThemeColors.textMuted)
          .margin({ left: 4 })
      }
      .margin({ right: 12 })

      Row() {
        Circle({ width: 8, height: 8 })
          .fill('#67C23A')
        Text('长老')
          .fontSize(11)
          .fontColor(ThemeColors.textMuted)
          .margin({ left: 4 })
      }

      Blank()

      Text('👆 点击展开/收起')
        .fontSize(10)
        .fontColor(ThemeColors.textMuted)
    }
    .width('100%')
    .padding({ left: 14, right: 14, top: 8, bottom: 8 })
    .backgroundColor(Color.White)
    .border({ width: { top: 1 }, color: '#EBEEF5' })
  }

  // ========== 递归树节点渲染 ==========
  @Builder TreeNodeBuilder(node: FamilyMember, isRoot: boolean, ancestorIds: Set<number>) {
    Column() {
      // 连接线（非根节点）
      if (!isRoot) {
        // 竖线
        Divider()
          .vertical(true)
          .height(20)
          .width(2)
          .color('#D4C5A9')
          .margin({ left: '50%' })

        // 横线
        Divider()
          .height(2)
          .width(30)
          .color('#D4C5A9')
      }

      // 节点卡片
      Row() {
        // 头像
        Column() {
          Text((node.real_name || node.nickname || node.username || '?')[0])
            .fontSize(18)
            .fontColor(Color.White)
            .fontWeight(FontWeight.Bold)
        }
        .width(40)
        .height(40)
        .borderRadius(20)
        .backgroundColor(avatarColorById(node.user_id || node.id))
        .justifyContent(FlexAlign.Center)

        // 信息区
        Column() {
          Row() {
            Text(node.real_name || node.nickname || node.username)
              .fontSize(13)
              .fontWeight(FontWeight.Medium)
              .fontColor('#5C4033')
              .maxLines(1)

            // 性别标记
            if (node.gender === 'male') {
              Text('♂')
                .fontSize(10)
                .fontColor('#409EFF')
                .margin({ left: 2 })
            } else if (node.gender === 'female') {
              Text('♀')
                .fontSize(10)
                .fontColor('#F56C6C')
                .margin({ left: 2 })
            }
          }

          if (node.nickname && node.real_name) {
            Text(node.nickname)
              .fontSize(10)
              .fontColor(ThemeColors.textMuted)
              .maxLines(1)
          }

          Row() {
            if (node.generation) {
              Text(node.generation)
                .fontSize(9)
                .fontColor('#B8945C')
            }
            if (node.position === 'owner') {
              Text('👑 族长')
                .fontSize(9)
                .fontColor('#E6A23C')
                .margin({ left: 4 })
            } else if (node.position === 'elder') {
              Text('🌟 长老')
                .fontSize(9)
                .fontColor('#67C23A')
                .margin({ left: 4 })
            }
          }
          .margin({ top: 2 })
        }
        .margin({ left: 6 })
        .alignItems(HorizontalAlign.Start)

        // 展开/收起图标
        if (this.hasChildren(node.id)) {
          Text(this.isExpanded(node.id) ? '▼' : '▶')
            .fontSize(10)
            .fontColor('#C0B090')
            .margin({ left: 4 })
        }
      }
      .padding({ top: 8, bottom: 8, left: 10, right: 10 })
      .backgroundColor(this.getNodeBgColor(node))
      .borderRadius(10)
      .border({
        width: 2,
        color: this.getNodeBorderColor(node),
        style: node.lineage_status === 'married_out' ? BorderStyle.Dashed : BorderStyle.Solid
      })
      .onClick(() => {
        if (this.hasChildren(node.id)) {
          this.toggleExpand(node.id);
        }
      })
      .gesture(
        LongPressGesture({ repeat: false, duration: 500 })
          .onAction(() => {
            this.goMemberProfile(node);
          })
      )

      // 配偶附属节点
      if (node.spouse_name && this.family &&
        (this.family as Record<string, Object>)['include_spouses'] === 1) {
        Text(`💑 ${node.spouse_name}`)
          .fontSize(10)
          .fontColor('#8B7355')
          .padding({ top: 2, bottom: 2, left: 8, right: 8 })
          .backgroundColor('#FAF8F5')
          .border({ width: 1, color: '#D4C5A9', style: BorderStyle.Dashed })
          .borderRadius(6)
          .margin({ top: 2 })
          .maxLines(1)
      }

      // 父节点"小尾巴"（有子节点且展开时）
      if (this.hasChildren(node.id) && this.isExpanded(node.id)) {
        Divider()
          .vertical(true)
          .height(12)
          .width(2)
          .color('#D4C5A9')
          .margin({ left: '50%' })
      }

      // 子节点（展开时显示）
      if (this.hasChildren(node.id) && this.isExpanded(node.id)) {
        // 子节点区域 - 水平排列
        Column() {
          Row() {
            ForEach(this.getChildren(node.id), (child: FamilyMember) => {
              Column() {
                this.TreeNodeBuilder(child, false, ancestorIds)
              }
              .alignItems(HorizontalAlign.Center)
              .margin({ left: 8, right: 8 })
            }, (child: FamilyMember) => child.id.toString())
          }
          .alignItems(VerticalAlign.Top)
          .padding({ top: 14 })
          .position({ x: 0, y: 0 })
        }
        .alignItems(HorizontalAlign.Center)
      }
    }
    .alignItems(HorizontalAlign.Center)
  }

  // 节点背景色
  getNodeBgColor(node: FamilyMember): string {
    if (node.lineage_status === 'married_out') return '#FEFAFA';
    if (node.lineage_status === 'uxorilocal') return '#FDFAFE';
    if (this.isExpanded(node.id)) return '#FEFCF7';
    return '#FFFFFF';
  }

  // 节点边框色
  getNodeBorderColor(node: FamilyMember): string {
    if (node.lineage_status === 'married_out') return '#E8B4B8';
    if (node.lineage_status === 'uxorilocal') return '#D4A0E0';
    if (this.hasChildren(node.id) && this.isExpanded(node.id)) return '#B8945C';
    if (this.hasChildren(node.id)) return '#D4B896';
    return '#E8E0D0';
  }
}
