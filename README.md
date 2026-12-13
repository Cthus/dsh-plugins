# dsh-plugins

个人开发和使用的 DeepSeek Harness（DSH）Web 插件。每个插件都是自包含的 DSH bundle：`package.json` 声明 `dsh.bundle.patch` 与 `dsh.client`，`cordis.patch.yml` 插入 Host 插件行，`client.js` 通过 Client Slots 挂载界面。插件不修改 DSH 本体，也没有构建步骤；安装、启用和停用都由插件管理器完成，运行时偏好保存在浏览器本地。

## 插件

| 插件 | 说明 |
|---|---|
| [notification-sound](plugins/notification-sound/README.md) | 会话回合结束时播放提示音；模型选择器旁的扬声器按钮控制开关，设置 → 通用里选择音色与音量。 |

![通知提示音：设置 → 通用中的偏好行](docs/notification-sound-settings.png)

## 安装

DSH → 设置 → 插件 → 添加插件，选择插件目录（例如 `plugins/notification-sound`），启用后刷新页面。插件依赖 DSH 的 Web profile（Desktop 或 `dsh web`）。卸载时在插件管理器中移除该行；浏览器中的偏好键不会自动清理。

## 结构

```
plugins/
  notification-sound/
    package.json        dsh.bundle.patch、dsh.client 与导出
    cordis.patch.yml    插入 Host 插件行
    index.js            Host 半边（无状态）
    client.js           Web Client：Slots、开关、Web Audio 提示音
    locale/             插件列表中的标题与描述
    icon.svg
docs/                   截图
```

## 开发

插件在运行中的 DSH 里通过 HMR 重载：安装后修改文件，再在插件页停用并启用该行即可生效，无需重启。界面只能通过 Client Slots 挂载；颜色使用 `--dsw-*` 主题变量，文案通过 `ctx.locale` 注册，焦点与键盘行为跟随宿主。

## 许可

MIT
