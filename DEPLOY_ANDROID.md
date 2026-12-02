# Android APK 自动发布

项目已配置 Capacitor 和 GitHub Actions。每次推送形如 `v1.0.0` 的 Git 标签，GitHub 会：

1. 安装 Node.js、Java 和 Android SDK。
2. 把离线刷题应用复制到 Capacitor 的 `www` 目录。
3. 生成 Android 工程并构建 APK。
4. 创建同名 GitHub Release。
5. 上传 APK 和 SHA-256 校验文件。

## 第一次发布

先确认代码已经提交到 GitHub，然后执行：

```powershell
cd "D:\科普\刑法必考刷题APP"
git add .
git commit -m "Add Android APK release workflow"
git push
git tag v1.0.0
git push origin v1.0.0
```

打开 GitHub 仓库的 **Actions** 页面，等待 `Build Android APK and publish release` 完成。

完成后进入 **Releases**，下载：

```text
xingzhi-v1.0.0-android.apk
```

安卓手机下载后，允许当前浏览器或文件管理器“安装未知应用”，然后安装。

## 后续更新

```powershell
git add .
git commit -m "Update questions"
git push
git tag v1.0.1
git push origin v1.0.1
```

注意必须每次都使用新的标签名，GitHub Release 才能创建新版本。

## 当前 APK 的签名

当前自动构建使用 Android 调试签名，适合个人安装和测试，能从 GitHub Release 下载后直接安装。

正式长期发布建议配置固定签名密钥：

1. 在安全的本地环境创建 `.jks` 密钥库。
2. 把密钥库内容转换为 Base64，存入 GitHub Actions Secret。
3. 把密码和别名存入 Secrets。
4. 修改 Gradle 的 `release` 签名配置。
5. 禁止将密钥文件提交到仓库。

调试签名在不同构建环境可能不同，因此不建议用于需要长期覆盖升级的正式版本。
