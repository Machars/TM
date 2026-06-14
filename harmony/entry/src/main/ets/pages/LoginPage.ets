import { router } from '@kit.ArkUI';
import { AuthStore } from '../store/AuthStore';
import { ThemeColors } from '../data/Constants';

@Entry
@Component
struct LoginPage {
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;

  // 模式切换
  @State mode: string = 'login'; // 'login' | 'register'
  @State loading: boolean = false;

  // 表单字段
  @State username: string = '';
  @State password: string = '';
  @State nickname: string = '';
  @State passwordVisible: boolean = false;

  // 错误提示
  @State usernameError: string = '';
  @State passwordError: string = '';
  @State nicknameError: string = '';

  /**
   * 如果已登录则直接跳转
   */
  aboutToAppear(): void {
    if (this.isLoggedIn) {
      this.goToFamilyList();
    }
  }

  switchMode(mode: string): void {
    this.mode = mode;
    this.username = '';
    this.password = '';
    this.nickname = '';
    this.usernameError = '';
    this.passwordError = '';
    this.nicknameError = '';
  }

  // ========== 表单校验 ==========

  validateLogin(): boolean {
    let valid = true;
    if (!this.username.trim()) {
      this.usernameError = '请输入用户名';
      valid = false;
    } else {
      this.usernameError = '';
    }
    if (!this.password) {
      this.passwordError = '请输入密码';
      valid = false;
    } else {
      this.passwordError = '';
    }
    return valid;
  }

  validateRegister(): boolean {
    let valid = true;
    if (!this.username.trim()) {
      this.usernameError = '请输入用户名';
      valid = false;
    } else if (this.username.trim().length < 3) {
      this.usernameError = '用户名至少3个字符';
      valid = false;
    } else {
      this.usernameError = '';
    }
    if (!this.password) {
      this.passwordError = '请输入密码';
      valid = false;
    } else if (this.password.length < 6) {
      this.passwordError = '密码至少6位';
      valid = false;
    } else {
      this.passwordError = '';
    }
    // 昵称选填，不校验
    this.nicknameError = '';
    return valid;
  }

  // ========== 登录 ==========

  async handleLogin(): Promise<void> {
    if (!this.validateLogin()) {
      return;
    }
    this.loading = true;
    const success = await AuthStore.login({
      username: this.username.trim(),
      password: this.password
    });
    this.loading = false;
    if (success) {
      this.goToFamilyList();
    }
  }

  // ========== 注册 ==========

  async handleRegister(): Promise<void> {
    if (!this.validateRegister()) {
      return;
    }
    this.loading = true;
    const success = await AuthStore.register({
      username: this.username.trim(),
      password: this.password,
      nickname: this.nickname.trim() || this.username.trim()
    });
    this.loading = false;
    if (success) {
      this.goToFamilyList();
    }
  }

  goToFamilyList(): void {
    router.replaceUrl({ url: 'pages/FamilyListPage' });
  }

  build() {
    Column() {
      // 卡片容器
      Column() {
        // 标题
        Text('TM 家族')
          .fontSize(28)
          .fontWeight(FontWeight.Bold)
          .fontColor(ThemeColors.textWarm)
          .textAlign(TextAlign.Center)
          .margin({ bottom: 6 })

        Text(this.mode === 'login' ? '请登录您的账号' : '注册一个新账号')
          .fontSize(14)
          .fontColor(ThemeColors.textSecondary)
          .textAlign(TextAlign.Center)
          .margin({ bottom: 28 })

        // ========== 登录表单 ==========
        if (this.mode === 'login') {
          Column() {
            // 用户名
            TextInput({ placeholder: '用户名', text: this.username })
              .type(InputType.Normal)
              .height(48)
              .fontSize(16)
              .backgroundColor(Color.White)
              .borderRadius(8)
              .borderColor(this.usernameError ? ThemeColors.danger : ThemeColors.borderLight)
              .borderWidth(1)
              .padding({ left: 12, right: 12 })
              .onChange((value: string) => {
                this.username = value;
                if (this.usernameError) {
                  this.usernameError = '';
                }
              })
              .onSubmit(() => {
                this.handleLogin();
              })

            if (this.usernameError) {
              Text(this.usernameError)
                .fontSize(12)
                .fontColor(ThemeColors.danger)
                .padding({ left: 4, top: 4 })
                .alignSelf(ItemAlign.Start)
            }

            // 密码
            Row() {
              TextInput({ placeholder: '密码', text: this.password })
                .type(this.passwordVisible ? InputType.Normal : InputType.Password)
                .height(48)
                .fontSize(16)
                .backgroundColor(Color.White)
                .layoutWeight(1)
                .borderRadius(0)
                .borderColor(Color.Transparent)
                .borderWidth(0)
                .padding({ left: 0 })
                .onChange((value: string) => {
                  this.password = value;
                  if (this.passwordError) {
                    this.passwordError = '';
                  }
                })
                .onSubmit(() => {
                  this.handleLogin();
                })

              Image(this.passwordVisible
                ? $r('sys.media.ohos_ic_public_eye_open')
                : $r('sys.media.ohos_ic_public_eye_close'))
                .width(20)
                .height(20)
                .fillColor(ThemeColors.textSecondary)
                .onClick(() => {
                  this.passwordVisible = !this.passwordVisible;
                })
            }
            .height(48)
            .width('100%')
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(this.passwordError ? ThemeColors.danger : ThemeColors.borderLight)
            .borderWidth(1)
            .padding({ left: 12, right: 12 })
            .margin({ top: 12 })

            if (this.passwordError) {
              Text(this.passwordError)
                .fontSize(12)
                .fontColor(ThemeColors.danger)
                .padding({ left: 4, top: 4 })
                .alignSelf(ItemAlign.Start)
            }

            // 登录按钮
            Button('登 录', { type: ButtonType.Capsule, stateEffect: true })
              .width('100%')
              .height(48)
              .fontSize(16)
              .fontWeight(FontWeight.Medium)
              .backgroundColor(ThemeColors.primary)
              .borderRadius(8)
              .margin({ top: 20 })
              .loading(this.loading)
              .onClick(() => {
                this.handleLogin();
              })
          }
          .width('100%')
        }

        // ========== 注册表单 ==========
        if (this.mode === 'register') {
          Column() {
            // 用户名
            TextInput({ placeholder: '用户名（3-20位）', text: this.username })
              .type(InputType.Normal)
              .height(48)
              .fontSize(16)
              .backgroundColor(Color.White)
              .borderRadius(8)
              .borderColor(this.usernameError ? ThemeColors.danger : ThemeColors.borderLight)
              .borderWidth(1)
              .padding({ left: 12, right: 12 })
              .onChange((value: string) => {
                this.username = value;
                if (this.usernameError) {
                  this.usernameError = '';
                }
              })
              .onSubmit(() => {
                this.handleRegister();
              })

            if (this.usernameError) {
              Text(this.usernameError)
                .fontSize(12)
                .fontColor(ThemeColors.danger)
                .padding({ left: 4, top: 4 })
                .alignSelf(ItemAlign.Start)
            }

            // 密码
            Row() {
              TextInput({ placeholder: '密码（至少6位）', text: this.password })
                .type(this.passwordVisible ? InputType.Normal : InputType.Password)
                .height(48)
                .fontSize(16)
                .backgroundColor(Color.White)
                .layoutWeight(1)
                .borderRadius(0)
                .borderColor(Color.Transparent)
                .borderWidth(0)
                .padding({ left: 0 })
                .onChange((value: string) => {
                  this.password = value;
                  if (this.passwordError) {
                    this.passwordError = '';
                  }
                })
                .onSubmit(() => {
                  this.handleRegister();
                })

              Image(this.passwordVisible
                ? $r('sys.media.ohos_ic_public_eye_open')
                : $r('sys.media.ohos_ic_public_eye_close'))
                .width(20)
                .height(20)
                .fillColor(ThemeColors.textSecondary)
                .onClick(() => {
                  this.passwordVisible = !this.passwordVisible;
                })
            }
            .height(48)
            .width('100%')
            .backgroundColor(Color.White)
            .borderRadius(8)
            .borderColor(this.passwordError ? ThemeColors.danger : ThemeColors.borderLight)
            .borderWidth(1)
            .padding({ left: 12, right: 12 })
            .margin({ top: 12 })

            if (this.passwordError) {
              Text(this.passwordError)
                .fontSize(12)
                .fontColor(ThemeColors.danger)
                .padding({ left: 4, top: 4 })
                .alignSelf(ItemAlign.Start)
            }

            // 昵称（选填）
            TextInput({ placeholder: '昵称（选填）', text: this.nickname })
              .type(InputType.Normal)
              .height(48)
              .fontSize(16)
              .backgroundColor(Color.White)
              .borderRadius(8)
              .borderColor(ThemeColors.borderLight)
              .borderWidth(1)
              .padding({ left: 12, right: 12 })
              .margin({ top: 12 })
              .onChange((value: string) => {
                this.nickname = value;
              })
              .onSubmit(() => {
                this.handleRegister();
              })

            // 注册按钮
            Button('注 册', { type: ButtonType.Capsule, stateEffect: true })
              .width('100%')
              .height(48)
              .fontSize(16)
              .fontWeight(FontWeight.Medium)
              .backgroundColor(ThemeColors.success)
              .borderRadius(8)
              .margin({ top: 20 })
              .loading(this.loading)
              .onClick(() => {
                this.handleRegister();
              })
          }
          .width('100%')
        }

        // 模式切换
        Row() {
          if (this.mode === 'login') {
            Text('还没有账号？')
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
            Text('立即注册')
              .fontSize(13)
              .fontColor(ThemeColors.primary)
              .fontWeight(FontWeight.Medium)
              .onClick(() => {
                this.switchMode('register');
              })
          } else {
            Text('已有账号？')
              .fontSize(13)
              .fontColor(ThemeColors.textSecondary)
            Text('去登录')
              .fontSize(13)
              .fontColor(ThemeColors.primary)
              .fontWeight(FontWeight.Medium)
              .onClick(() => {
                this.switchMode('login');
              })
          }
        }
        .margin({ top: 16 })
        .justifyContent(FlexAlign.Center)

        // 提示
        if (this.mode === 'login') {
          Text('管理员: admin / admin123')
            .fontSize(12)
            .fontColor(ThemeColors.textMuted)
            .textAlign(TextAlign.Center)
            .margin({ top: 12 })
        }
      }
      .width('88%')
      .maxWidth(380)
      .padding({ top: 36, bottom: 36, left: 24, right: 24 })
      .backgroundColor(Color.White)
      .borderRadius(12)
      .shadow({
        color: '#33000000',
        radius: 20,
        offsetY: 4
      })
    }
    .width('100%')
    .height('100%')
    .justifyContent(FlexAlign.Center)
    // 渐变背景
    .linearGradient({
      direction: GradientDirection.BottomRight,
      colors: [['#667EEA', 0], ['#764BA2', 1]]
    })
  }
}
