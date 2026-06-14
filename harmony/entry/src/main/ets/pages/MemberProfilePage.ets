import { router, promptAction } from '@kit.ArkUI';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyMember } from '../data/Models';
import { ThemeColors, positionLabel, positionColor, lineageStatusLabel, toChineseRank } from '../data/Constants';

@Entry
@Component
struct MemberProfilePage {
  @State loading: boolean = true;
  @State member: FamilyMember | null = null;
  @State familyId: number = 0;
  @State memberId: number = 0;
  @State userId: number = 0;
  @State canEdit: boolean = false;

  // 编辑状态
  @State editing: boolean = false;
  @State saving: boolean = false;
  @State parents: FamilyMember[] = [];

  // 编辑表单（简化，只显示当前档案，编辑走独立页面）
  aboutToAppear(): void {
    const params = router.getParams() as Record<string, Object>;
    if (params) {
      this.familyId = params['familyId'] as number || 0;
      this.memberId = params['memberId'] as number || 0;
      this.userId = params['userId'] as number || 0;
      this.canEdit = params['canEdit'] as boolean || false;
    }
    this.fetchMember();
  }

  async fetchMember(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getMembers(this.familyId);
      const members = res.data || [];
      const found = members.find((m: FamilyMember) => m.id === this.memberId);
      if (found) {
        this.member = found;
      }
      this.parents = members.filter((m: FamilyMember) =>
        m.id !== this.memberId && m.lineage_status !== 'married_out'
      );
    } catch { /* handled */ }
    this.loading = false;
  }

  get parentName(): string {
    if (!this.member?.parent_id) return '始祖';
    const p = this.parents.find(m => m.id === this.member!.parent_id);
    return p ? (p.real_name || p.nickname || p.username || '-') : '-';
  }

  build() {
    Column() {
      // 标题栏
      Row() {
        Image($r('sys.media.ohos_ic_public_back'))
          .width(24).height(24).fillColor(Color.White)
          .onClick(() => { router.back(); })
        Text('📋 成员档案')
          .fontSize(18).fontWeight(FontWeight.Bold).fontColor(Color.White).margin({ left: 12 })
        Blank()
        if (this.canEdit) {
          Button('编辑')
            .fontSize(13).height(32).backgroundColor('#FFFFFF30').fontColor(Color.White).borderRadius(16)
            .onClick(() => {
              router.pushUrl({
                url: 'pages/MyFamilyProfilePage',
                params: { familyId: this.familyId, memberId: this.memberId, userId: this.userId } as Record<string, Object>
              });
            })
        }
      }
      .width('100%').padding({ left: 16, right: 16, top: 8, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      if (this.loading) {
        LoadingProgress().width(40).height(40).margin({ top: 80 })
      } else if (this.member) {
        Scroll() {
          Column() {
            // 头部卡片
            Column() {
              // 头像
              Column() {
                Text((this.member.real_name || this.member.nickname || this.member.username || '?')[0])
                  .fontSize(32).fontColor(Color.White).fontWeight(FontWeight.Bold)
              }
              .width(72).height(72).borderRadius(36)
              .backgroundColor(ThemeColors.primary)
              .justifyContent(FlexAlign.Center)
              .margin({ bottom: 10 })

              // 姓名
              if (this.member.real_name) {
                Text(this.member.real_name)
                  .fontSize(22).fontWeight(FontWeight.Bold).fontColor('#8B5E3C')
                  .margin({ bottom: 2 })
              }
              Text(this.member.nickname || this.member.username)
                .fontSize(15).fontColor('#303133').margin({ bottom: 6 })

              // 身份标签
              Row() {
                Text(positionLabel(this.member.position))
                  .fontSize(11).fontColor(Color.White)
                  .padding({ left: 10, right: 10, top: 3, bottom: 3 })
                  .borderRadius(10).backgroundColor(positionColor(this.member.position))

                if (this.member.gender) {
                  Text(this.member.gender === 'male' ? '♂' : '♀')
                    .fontSize(13).fontWeight(FontWeight.Bold)
                    .fontColor(this.member.gender === 'male' ? '#409EFF' : '#F56C6C')
                    .margin({ left: 10 })
                }

                if (this.member.lineage_status && this.member.lineage_status !== 'main') {
                  Text(lineageStatusLabel(this.member.lineage_status))
                    .fontSize(11).fontColor(Color.White)
                    .padding({ left: 8, right: 8, top: 2, bottom: 2 })
                    .borderRadius(8).backgroundColor('#909399')
                    .margin({ left: 8 })
                }
              }.margin({ bottom: 4 })

              if (this.member.joined_at) {
                Text(`加入于 ${this.member.joined_at}`)
                  .fontSize(12).fontColor(ThemeColors.textMuted)
              }
            }
            .width('100%').padding({ top: 20, bottom: 20 })
            .backgroundColor(Color.White).borderRadius(10)
            .margin({ top: 16, left: 16, right: 16 })
            .alignItems(HorizontalAlign.Center)

            // 基本信息
            this.sectionCard('📋 基本信息', () => {
              Column() {
                this.infoRow('世代', this.member.generation || '-')
                this.infoRow('字辈', this.member.generation_char || '-')
                this.infoRow('排行', this.member.sibling_rank ? `第${toChineseRank(this.member.sibling_rank)}` : '-')
                this.infoRow('父节点', this.parentName)
                this.infoRow('字', this.member.style_name || '-')
                this.infoRow('生辰', this.member.birth_date || '-')
                this.infoRow('忌日', this.member.death_date || '-')
                if (this.member.burial_location) {
                  this.infoRow('安葬地', this.member.burial_location)
                }
              }.width('100%')
            })

            // 配偶信息
            if (this.member.spouse_name) {
              this.sectionCard('💑 配偶信息', () => {
                Column() {
                  this.infoRow('配偶', this.member.spouse_name)
                }.width('100%')
              })
            }

            // 学历职业
            if (this.member.education || this.member.occupation) {
              this.sectionCard('🎓 学历职业', () => {
                Column() {
                  if (this.member.education) this.infoRow('学历', this.member.education)
                  if (this.member.occupation) this.infoRow('职业', this.member.occupation)
                }.width('100%')
              })
            }

            // 联系方式
            if (this.member.phone || this.member.wechat || this.member.qq || this.member.address) {
              this.sectionCard('📞 联系方式', () => {
                Column() {
                  if (this.member.phone) this.infoRow('电话', this.member.phone)
                  if (this.member.wechat) this.infoRow('微信', this.member.wechat)
                  if (this.member.qq) this.infoRow('QQ', this.member.qq)
                  if (this.member.address) this.infoRow('地址', this.member.address)
                }.width('100%')
              })
            }

            // 生平传记
            if (this.member.biography) {
              this.sectionCard('📖 生平传记', () => {
                Text(this.member.biography)
                  .fontSize(14).fontColor('#303133').lineHeight(24).width('100%')
              })
            }

            Blank().height(30)
          }.width('100%')
        }
        .layoutWeight(1).scrollBar(BarState.Off).backgroundColor('#F5F5F5')
      }
    }
    .width('100%').height('100%')
  }

  @Builder sectionCard(title: string, content: () => void) {
    Column() {
      Text(title)
        .fontSize(15).fontWeight(FontWeight.Bold).fontColor('#303133')
        .margin({ bottom: 10 })
      content()
    }
    .width('100%').padding(16).backgroundColor(Color.White).borderRadius(10)
    .margin({ top: 12, left: 16, right: 16 })
  }

  @Builder infoRow(label: string, value: string) {
    Row() {
      Text(label)
        .fontSize(13).fontColor(ThemeColors.textSecondary).width(70)
      Text(value)
        .fontSize(13).fontColor('#303133').layoutWeight(1)
    }
    .width('100%').padding({ top: 8, bottom: 8 })
    .border({ width: { bottom: 1 }, color: '#F5F7FA' })
  }
}
