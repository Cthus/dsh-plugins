# notification-sound

会话回合结束时在 Web GUI 里播放一声提示音。控制面在输入框的模型选择器旁；开关、音色与音量同时出现在设置 → 通用。声音由 Web Audio 实时合成，不携带音频文件；偏好保存在浏览器 `localStorage`，同一浏览器的所有会话共用。

## 使用

| 位置 | 操作 |
|---|---|
| 输入框工具栏（模型选择器左侧） | 扬声器按钮：波纹为开，斜杠为关；点击切换。 |
| 设置 → 通用 → 通知提示音 | 开关、音色（低频 / 中频 / 高频）、音量、试听。 |

![输入框工具栏中的提示音按钮](../../docs/notification-sound-composer.png)

![设置 → 通用中的完整偏好行](../../docs/notification-sound-settings.png)

偏好键：

| 键 | 取值 | 默认 |
|---|---|---|
| `dsh.notification-sound.enabled` | `on` / `off` | `on` |
| `dsh.notification-sound.tone` | `low` / `mid` / `high` | `mid` |
| `dsh.notification-sound.volume` | 0–100 | `100` |

## 何时发声

Client 订阅 DSH 的 Session 状态表，在任一 Session 的 `running` 由 true 变为 false 时播放一次；监听器挂在根级 `shell.overlay`，停留在设置或插件页时同样生效。失败或被手动停止的回合同样只产生一次 idle 变化，因此也会发声。1.2 秒内的连续变化合并为一次。

## 音色

| 预设 | 音符 | 延迟 | 衰减 | 音量 |
|---|---|---|---|---|
| low | C5 523.25 → G5 783.99 | 0 / 0.16 s | 0.75 / 0.85 s | 0.20 / 0.13 |
| mid | C6 1046.5 → G6 1567.98 | 0 / 0.13 s | 0.55 / 0.65 s | 0.16 / 0.11 |
| high | G6 1567.98 → D7 2349.32 | 0 / 0.10 s | 0.40 / 0.45 s | 0.12 / 0.08 |

每个音由正弦波叠加一个低增益八度泛音构成；参数在 `client.js` 的 `TONE_PRESETS` 中，界面只负责选择预设。

## 安装

通过插件管理器添加本目录并启用；DSH 需要在 Web profile 下运行（Desktop 或 `dsh web`）。卸载时在插件管理器中移除该行，浏览器里的三个偏好键可手动清理。

## 限制

- 偏好按浏览器保存，不随 Host 设置同步。
- 没有自定义音频文件，也没有音量以外的调节项。
- 浏览器要求一次用户交互后才允许 Web Audio；开启开关或点击试听本身就会完成解锁。
