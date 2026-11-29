# Game plays you

**Clash of Clans Is Playing You!**

> **Current Version:** v0.4.0 — **Pure HarmonyOS Edition (via DroiTong)**

## Overview

这是一个非官方的《部落冲突》本地计时助手。应用通过用户主动授权的系统录屏与本地 OCR，识别当前游戏画面中可见的建筑升级、实验研究倒计时，并创建独立的系统闹钟。

当前版本面向华为纯血鸿蒙设备上的卓易通运行环境。**Pure HarmonyOS Edition (via DroiTong) 指在纯血鸿蒙系统的卓易通中运行 Android APK，不代表这是 ArkTS 原生鸿蒙应用。**

## Download

[Download Game plays you v0.4.0 — Pure HarmonyOS Edition](./dist/Game-plays-you-v0.4.0-pure-harmonyos.apk)

- 文件大小：47,994,310 bytes（约 45.8 MiB）
- Package：`com.jiaqi.coctimer`
- Minimum Android：Android 8.0（API 26）
- Target Android：API 35
- SHA-256：`68757F8175205429BD8B140C7209D55BF8A9D0D79CF42E3D7D0CA8B7CA4E6B05`

当前 APK 使用测试签名。后续更新应沿用相同签名，以便覆盖安装并保留本地数据。

## Features

- **Dual Worlds：**主世界与建筑大师基地分别展示。
- **Nearest Completion：**按预计完成时间排序，并突出每个世界的最近项目。
- **Automatic Alarms：**新出现的倒计时需连续两次识别一致后才自动创建闹钟。
- **Boost Recalculation：**根据倍率、加速剩余时间和连续倒计时下降速度重新计算完成时刻。
- **Multiple Accounts：**按“账号 → 世界 → 项目”分块显示，各账号的倒计时、倍率与闹钟互相隔离。
- **Independent Reminders：**游戏退后台或应用被清理后停止 OCR，但已有系统闹钟继续保留。
- **Manual Correction：**支持手动补录、项目校正、倍率校正及 5 秒测试闹钟。
- **Offline OCR：**识别模型随 APK 打包，无需联网下载模型。
- **In-App Updates：**自动或手动检查 GitHub Release，显示更新日志并跳转浏览器下载。
- **Strict OCR Filtering：**排除“建议升级”列表、应用自身小窗文字和无进行中证据的研究选项；位置与剩余时间一致的重复项目只保留一个。
- **Custom Branding：**应用名称统一为 Game plays you，使用定制桌面图标。

## In-App Updates

应用启动后最多每 12 小时自动检查一次，也可以随时点击“检查更新”。更新检查只读取 `Drench-Moon/AI_ware` 仓库中标签以 `game-plays-you-v` 开头的正式 Release，不会把其他子项目的 Release 当作本软件更新。

发现更高版本后，应用会显示版本号和更新日志。点击“下载更新”跳转到浏览器中的 APK 地址，或点击“查看更新详情”打开 Release 页面。下载后直接覆盖安装，不要先卸载，以保留账号和闹钟。

## Supported Boosts

| Boost | Supported Rate |
|---|---:|
| Builder Potion | 10× / 24× |
| Builder Meal / Builder Bite | 2× |
| Research Potion | 24× |
| Study Soup | 4× |
| Clock Tower | 10× |

倍率识别依赖当前画面中实际出现的道具名称、倍率或生效倒计时。若游戏版式导致识别不准确，可立即使用“倍率校正”。

## Supported Devices

| Platform | Status |
|---|---|
| Huawei Mate 80 + DroiTong | 当前目标版本；游戏与本应用必须位于同一卓易通环境 |
| Other Huawei Android / EMUI / HarmonyOS devices | 可尝试安装同一 APK，系统需兼容 Android 8.0 或更高版本 |
| Native HarmonyOS game outside DroiTong | 不支持；卓易通内的 Android 应用不能读取外部原生鸿蒙游戏画面 |

## Installation

1. 将 APK 导入卓易通并完成安装。
2. 确保《部落冲突》和本应用都运行在卓易通内。
3. 打开应用，按提示授予通知、使用情况访问、精确闹钟和系统录屏权限。
4. 在卓易通应用管理中允许通知、响铃与振动；如系统提供后台运行或电池管理选项，请允许后台运行。
5. 另一台华为设备安装同一 APK，并按其系统版本开放对应权限。

## Usage

1. 在“账号管理”中添加游戏账号，建议名称与游戏内昵称对应。
2. 选择“当前检测账号”，再选择自动识别世界或固定世界。
3. 点击“开启检测与提醒”，亲自确认系统录屏授权。
4. 返回游戏，并打开能看到建筑或研究倒计时的界面。
5. 回到应用可查看各账号、各世界的预计完成时间；点击任意项目可手动校正或删除。
6. 首次使用时，先执行“5 秒后测试闹钟”并锁屏，确认真机通知与响铃策略符合预期。

## Multi-Account Behavior

- 新 OCR 数据只写入当前选择的检测账号。
- 切换游戏账号后，请先在应用中选择对应账号，避免数据串号。
- 所有账号已创建的闹钟同时有效，不受当前选中账号影响。
- 删除账号会取消该账号的全部闹钟并删除对应记录，不影响其他账号。
- 从旧版升级时，已有数据会自动归入“账号 1”。请直接覆盖安装，不要先卸载。
- 升级到 v0.4.0 后首次启动会一次性清除旧版 OCR 自动项目并取消对应闹钟，避免旧误报继续触发；手动补录/校正项目保留，真实项目需重新连续识别两次后才建闹钟。

## Alarm Behavior

- 游戏位于前台且检测服务正在运行时，才会进行 OCR。
- 游戏退后台、锁屏或应用进程被清理时，实时检测暂停。
- 已创建的闹钟由 Android `AlarmManager` 独立保存，不依赖 OCR 服务持续运行。
- 在应用内主动关闭主按钮才会取消全部闹钟。
- 重启后支持恢复尚未过期的闹钟，但实际效果受卓易通及华为后台策略限制。
- 未授予精确闹钟权限时，系统可能使用省电模式下的近似提醒。

## Privacy and Safety

- 不读取游戏内存，不注入代码，不自动点击，不使用无障碍控制游戏。
- `INTERNET` 权限仅用于读取公开 GitHub Release 更新信息；OCR 在本地完成，不上传游戏画面或计时数据。
- 不申请 `ACCESS_NETWORK_STATE` 权限，不提供自动下载或静默安装。
- 使用情况访问权限仅用于确认《部落冲突》是否位于前台，避免读取其他应用内容。
- 系统录屏授权由用户主动开启，每次授权策略以系统为准。

## Limitations

- 只能识别当前游戏画面中实际显示的倒计时，不能读取未显示的建筑或研究数据。
- OCR 可能受字体、分辨率、语言、遮挡、动画和游戏版本影响。
- 自动世界识别不准确时，请使用固定世界选项。
- 多账号归属当前采用手动选择，不根据游戏昵称自动切换。
- 当前版本已通过桌面构建与自动化测试，但仍需目标真机和实际游戏截图进一步校准。

## Build

要求：JDK 17、Android SDK 35，以及 Gradle Wrapper 所需的构建环境。

在 `local.properties` 中配置本机 Android SDK 路径，然后执行：

```powershell
.\gradlew.bat testDebugUnitTest assembleDebug lintDebug
```

Windows 构建路径建议只包含 ASCII 字符，避免部分 Android 与测试工具对中文路径兼容不良。

## Verification

当前版本已完成：

- 28 个 JVM 单元测试，覆盖时间解析、倍率计算、双世界分类、多账号隔离、前台状态、版本比较，以及建议升级、自身小窗文字和研究选项的误报过滤。
- Android Lint。
- Debug APK 构建。
- APK 签名校验。
- 安装包权限检查，确认 `INTERNET` 仅用于更新检查，且未合并 `ACCESS_NETWORK_STATE`。
- SHA-256 文件校验。

## Directory Structure

```text
clash-of-clans-is-playing-you/
├── app/                         # Android application and tests
├── dist/                        # Installable APK
├── gradle/                      # Gradle Wrapper
├── build.gradle.kts
├── settings.gradle.kts
├── gradle.properties
├── gradlew
├── gradlew.bat
└── README.md
```

## Disclaimer

本项目是非官方工具，与 Supercell 没有隶属或授权关系。虽然本应用避免了内存修改、代码注入和自动操作，但 Supercell 服务条款可能对未经许可的第三方软件作进一步限制，因此无法承诺绝对零封号风险。使用者应自行评估并遵守游戏条款。
