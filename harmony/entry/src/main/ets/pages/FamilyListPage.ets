import { router } from '@kit.ArkUI';
import { promptAction } from '@kit.ArkUI';
import { AuthStore } from '../store/AuthStore';
import { FamilyApi } from '../data/FamilyApi';
import { FamilyInfo } from '../data/Models';
import { ThemeColors } from '../data/Constants';

@Entry
@Component
struct FamilyListPage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  @State loading: boolean = false;
  @State families: FamilyInfo[] = [];
  @State myFamilyInfo: MyFamilyInfo | null = null;
  @State page: number = 1;
  @State total: number = 0;
  @State pageSize: number = 12;

  // 搜索筛选
  @State keyword: string = '';
  @State surname: string = '';
  @State region: string = '';

  // 热门姓氏
  private hotSurnames: string[] = ['李', '王', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴'];
  private regionOptions: string[] = [
    '山东', '河南', '河北', '山西', '陕西', '甘肃', '青海',
    '江苏', '浙江', '安徽', '福建', '江西', '广东', '广西',
    '湖南', '湖北', '四川', '贵州', '云南', '海南',
    '北京', '上海', '天津', '重庆', '东北地区', '海外'
  ];

  aboutToAppear(): void {
    if (!this.isLoggedIn) {
      router.replaceUrl({ url: 'pages/LoginPage' });
      return;
    }
    this.fetchList();
    this.fetchMyFamily();
  }

  async fetchList(): Promise<void> {
    this.loading = true;
    try {
      const res = await FamilyApi.getList({
        page: this.page,
        pageSize: this.pageSize,
        keyword: this.keyword,
        surname: this.surname,
        region: this.region
      } as Record<string, string | number | boolean>);
      this.families = res.data.list || [];
      this.total = res.data.total || 0;
    } catch {
      // toast already handled by HttpClient
    }
    this.loading = false;
  }

  async fetchMyFamily(): Promise<void> {
    try {
      const res = await FamilyApi.myFamily();
      if (res.data && (res.data as any).family_id) {
        this.myFamilyInfo = res.data as unknown as MyFamilyInfo;
      }
    } catch {
      this.myFamilyInfo = null;
    }
  }

  pickSurname(s: string): void {
    if (this.surname === s) {
      this.surname = '';
    } else {
      this.surname = s;
    }
    this.page = 1;
    this.fetchList();
  }

  onSearchChange(value: string): void {
    this.keyword = value;
    // 简化：不实现防抖，用户点击搜索按钮触发
  }

  doSearch(): void {
    this.page = 1;
    this.fetchList();
  }

  onRegionChange(value: string): void {
    this.region = value;
    this.page = 1;
    this.fetchList();
  }

  goFamilyHome(familyId: number): void {
    router.pushUrl({ url: 'pages/FamilyHomePage', params: { familyId: familyId } });
  }

  goCreate(): void {
    router.pushUrl({ url: 'pages/FamilyCreatePage' });
  }

  build() {
    Column() {
      // 顶部标题栏
      Row() {
        Text('🏰 家族广场')
          .fontSize(20)
          .fontWeight(FontWeight.Bold)
          .fontColor(Color.White)
          .layoutWeight(1)

        if (this.isLoggedIn) {
          Button('+ 创建家族')
            .fontSize(14)
            .fontColor(Color.White)
            .backgroundColor('#FFFFFF30')
            .borderRadius(20)
            .height(36)
            .padding({ left: 16, right: 16 })
            .onClick(() => {
              this.goCreate();
            })
        }
      }
      .width('100%')
      .padding({ left: 16, right: 16, top: 12, bottom: 12 })
      .backgroundColor(ThemeColors.primary)

      Scroll() {
        Column() {
          // 横幅
          Column() {
            Text('探寻宗族渊源，传承家族文化')
              .fontSize(15)
              .fontColor(Color.White)
              .opacity(0.85)
          }
          .width('100%')
          .padding({ top: 28, bottom: 28 })
          .justifyContent(FlexAlign.Center)
          .linearGradient({
            direction: GradientDirection.BottomEnd,
            colors: [['#434190', 0], ['#8B5CF6', 1]]
          })

          // 搜索区域
          Column() {
            Row() {
              TextInput({ placeholder: '搜索家族名称、姓氏、地区...', text: this.keyword })
                .type(InputType.Normal)
                .height(44)
                .backgroundColor(Color.White)
                .borderRadius(8)
                .layoutWeight(1)
                .fontSize(15)
                .onChange((value: string) => {
                  this.onSearchChange(value);
                })
                .onSubmit(() => {
                  this.doSearch();
                })

              Button('搜索')
                .fontSize(14)
                .height(44)
                .backgroundColor(ThemeColors.primary)
                .borderRadius(8)
                .margin({ left: 8 })
                .onClick(() => {
                  this.doSearch();
                })
            }
            .width('100%')

            // 地区选择
            Row() {
              ForEach(this.regionOptions.slice(0, 8), (r: string) => {
                Text(r)
                  .fontSize(12)
                  .padding({ left: 10, right: 10, top: 4, bottom: 4 })
                  .borderRadius(12)
                  .backgroundColor(this.region === r ? ThemeColors.primary : '#F5F7FA')
                  .fontColor(this.region === r ? Color.White : ThemeColors.textSecondary)
                  .margin({ right: 6, top: 8 })
                  .onClick(() => {
                    this.onRegionChange(this.region === r ? '' : r);
                  })
              })
            }
            .width('100%')
            .wrap(FlexWrap.Wrap)

            // 热门姓氏
            Row() {
              Text('热门姓氏：')
                .fontSize(13)
                .fontColor(ThemeColors.textSecondary)
                .margin({ top: 10 })

              ForEach(this.hotSurnames, (s: string) => {
                Text(`${s}氏`)
                  .fontSize(12)
                  .padding({ left: 10, right: 10, top: 4, bottom: 4 })
                  .borderRadius(12)
                  .backgroundColor(this.surname === s ? ThemeColors.primary : '#F5F7FA')
                  .fontColor(this.surname === s ? Color.White : ThemeColors.textSecondary)
                  .margin({ right: 6, top: 10 })
                  .onClick(() => {
                    this.pickSurname(s);
                  })
              })
            }
            .width('100%')
            .wrap(FlexWrap.Wrap)
          }
          .width('100%')
          .padding({ left: 16, right: 16, top: 12, bottom: 8 })

          // 我的家族提示
          if (this.myFamilyInfo) {
            Row() {
              Text(`🏠 我的家族：${this.myFamilyInfo.family_name}`)
                .fontSize(14)
                .fontWeight(FontWeight.Medium)
                .fontColor('#303133')
                .layoutWeight(1)

              Button('进入')
                .fontSize(13)
                .height(32)
                .backgroundColor(ThemeColors.primary)
                .borderRadius(16)
                .onClick(() => {
                  this.goFamilyHome(this.myFamilyInfo!.family_id);
                })
            }
            .width('100%')
            .padding({ left: 14, right: 14, top: 10, bottom: 10 })
            .backgroundColor('#F0F9EB')
            .borderRadius(8)
            .margin({ left: 16, right: 16, top: 10 })
          }

          // 空格 & 加载中
          if (this.loading) {
            LoadingProgress()
              .width(36)
              .height(36)
              .margin({ top: 60 })
          }

          // 卡片网格
          if (!this.loading && this.families.length > 0) {
            Grid() {
              ForEach(this.families, (f: FamilyInfo) => {
                GridItem() {
                  Column() {
                    // 加入模式角标
                    Row() {
                      Blank()
                      Text(f.join_mode === 'free' ? '自由加入' : '审批加入')
                        .fontSize(11)
                        .fontColor(f.join_mode === 'free' ? '#67C23A' : ThemeColors.textSecondary)
                        .padding({ left: 8, right: 8, top: 2, bottom: 2 })
                        .borderRadius(10)
                        .backgroundColor(f.join_mode === 'free' ? '#F0F9EB' : '#F5F7FA')
                    }
                    .width('100%')
                    .margin({ bottom: 4 })

                    // 堂号
                    if (f.hall_name) {
                      Text(f.hall_name)
                        .fontSize(12)
                        .fontColor('#B8945C')
                        .maxLines(1)
                        .textAlign(TextAlign.Center)
                        .margin({ bottom: 4 })
                    }

                    // 姓氏
                    if (f.surname) {
                      Text(`${f.surname}氏`)
                        .fontSize(13)
                        .fontColor(ThemeColors.primary)
                        .fontWeight(FontWeight.Medium)
                        .textAlign(TextAlign.Center)
                        .margin({ bottom: 2 })
                    }

                    // 家族名称
                    Text(f.name)
                      .fontSize(16)
                      .fontWeight(FontWeight.Bold)
                      .fontColor('#303133')
                      .maxLines(1)
                      .textAlign(TextAlign.Center)
                      .margin({ bottom: 8 })

                    // 标签
                    Row() {
                      if (f.branch_name) {
                        Text(`🏠 ${f.branch_name}`)
                          .fontSize(11)
                          .fontColor('#8B7355')
                          .backgroundColor('#FDF6EC')
                          .padding({ left: 6, right: 6, top: 2, bottom: 2 })
                          .borderRadius(8)
                      }
                      if (f.region) {
                        Text(`📍 ${f.region}`)
                          .fontSize(11)
                          .fontColor(ThemeColors.textSecondary)
                          .backgroundColor('#F5F7FA')
                          .padding({ left: 6, right: 6, top: 2, bottom: 2 })
                          .borderRadius(8)
                          .margin({ left: 4 })
                      }
                    }
                    .width('100%')
                    .justifyContent(FlexAlign.Center)
                    .margin({ bottom: 8 })

                    // 简介
                    Text(f.description || '这个家族还没有简介...')
                      .fontSize(12)
                      .fontColor(ThemeColors.textSecondary)
                      .maxLines(2)
                      .textAlign(TextAlign.Center)
                      .height(36)

                    // 底部分割
                    Divider()
                      .margin({ top: 10, bottom: 8 })
                      .color('#F5F7FA')

                    // 成员数
                    Row() {
                      Text(`👥 ${f.member_count || 0} 族人`)
                        .fontSize(12)
                        .fontColor('#606266')

                      if (this.myFamilyInfo && this.myFamilyInfo.family_id === f.id) {
                        Text('已加入')
                          .fontSize(11)
                          .fontColor('#67C23A')
                          .backgroundColor('#F0F9EB')
                          .padding({ left: 8, right: 8, top: 2, bottom: 2 })
                          .borderRadius(8)
                          .margin({ left: 8 })
                      }
                    }
                    .width('100%')
                    .justifyContent(FlexAlign.Center)
                  }
                  .width('100%')
                  .padding(14)
                  .backgroundColor(Color.White)
                  .borderRadius(10)
                  .border({ width: 1, color: '#EBEEF5' })
                  .onClick(() => {
                    this.goFamilyHome(f.id);
                  })
                }
              })
            }
            .columnsTemplate('1fr 1fr')
            .columnsGap(10)
            .rowsGap(10)
            .padding({ left: 16, right: 16, top: 12, bottom: 16 })
            .width('100%')
          }

          // 空状态
          if (!this.loading && this.families.length === 0) {
            Column() {
              Text('🥲')
                .fontSize(48)
                .margin({ bottom: 12 })
              Text('暂未找到匹配的家族')
                .fontSize(14)
                .fontColor(ThemeColors.textSecondary)
              Text('换个关键词试试？')
                .fontSize(13)
                .fontColor(ThemeColors.textMuted)
                .margin({ top: 4 })
            }
            .width('100%')
            .padding({ top: 60, bottom: 40 })
            .justifyContent(FlexAlign.Center)
          }

          // 底部分页（简化：上一页/下一页）
          if (this.total > this.pageSize) {
            Row() {
              Button('上一页')
                .fontSize(13)
                .height(36)
                .backgroundColor(this.page <= 1 ? '#F5F7FA' : ThemeColors.bgWarm2)
                .fontColor(this.page <= 1 ? ThemeColors.textMuted : ThemeColors.primary)
                .borderRadius(8)
                .enabled(this.page > 1)
                .onClick(() => {
                  if (this.page > 1) {
                    this.page--;
                    this.fetchList();
                  }
                })

              Text(`${this.page} / ${Math.ceil(this.total / this.pageSize)}`)
                .fontSize(13)
                .fontColor(ThemeColors.textSecondary)
                .margin({ left: 16, right: 16 })

              Button('下一页')
                .fontSize(13)
                .height(36)
                .backgroundColor(this.page * this.pageSize >= this.total ? '#F5F7FA' : ThemeColors.bgWarm2)
                .fontColor(this.page * this.pageSize >= this.total ? ThemeColors.textMuted : ThemeColors.primary)
                .borderRadius(8)
                .enabled(this.page * this.pageSize < this.total)
                .onClick(() => {
                  if (this.page * this.pageSize < this.total) {
                    this.page++;
                    this.fetchList();
                  }
                })
            }
            .width('100%')
            .justifyContent(FlexAlign.Center)
            .padding({ top: 8, bottom: 20 })
          }

          // 安全区底部
          Blank().height(20)
        }
        .width('100%')
      }
      .layoutWeight(1)
      .scrollBar(BarState.Off)
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#F5F5F5')
  }
}

// 兼容 myFamily 返回类型
interface MyFamilyInfo {
  family_id: number;
  family_name: string;
  position: string;
  member_count?: number;
}
