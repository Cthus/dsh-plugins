# DSH Plugins

个人开发与使用的 **DeepSeek Harness (DSH)** Web 插件集合。每个插件都是一个独立的
DSH bundle，无需编译，通过 DSH 的插件管理器即可安装。

A personal collection of DSH (DeepSeek Harness) Web plugins. Each plugin is a
standalone bundle that installs through the DSH plugin manager — no build step.

## 插件列表

| 插件 | 功能 | 状态 |
| --- | --- | --- |
| [notification-sound](./plugins/notification-sound) | 会话回合结束时播放提示音；模型选择器旁有快捷开关，设置 → 通用里可调音色与音量 | 可用 |

## 通知提示音（notification-sound）

- 会话回合结束时播放一声柔和的两音提示音（Web Audio 实时合成，不带音频文件、离线可用）。
- 输入框的模型选择器左侧有一个扬声器按钮，点一下即可关闭/开启。
- **设置 → 通用 → 通知提示音** 提供完整设置：开关、低频 / 中频 / 高频、音量滑杆、试听。
- 开关、音色、音量保存在浏览器 `localStorage`，同一浏览器的所有会话共用，多窗口自动同步。
- 监听器挂在全局层，即使当前打开的是设置或插件页，后台会话结束也会响。

![输入框工具栏中的提示音开关，位于模型选择器左侧](./screenshots/notification-sound-composer.png)

## 安装

1. 克隆或下载本仓库。
2. 打开 DSH → **设置 → 插件 → 添加插件**，选择对应插件目录（例如
   `plugins/notification-sound`）。
3. 插件出现在列表中后启用；如果界面没有立即出现，刷新一次页面。

插件不依赖 `node_modules`，不需要 `pnpm install`，也不需要重启 DSH。

## 目录结构

```
plugins/
  notification-sound/
    package.json          # dsh.bundle.patch 与 dsh.client 声明
    cordis.patch.yml      # 注册 Host 插件行
    index.js              # Host 半边（无状态）
    client.js             # Web Client：槽位注册、开关、音效
    locale/               # 插件列表里的标题与描述（中/英）
    icon.svg
screenshots/
```

## 开发约定

- UI 全部通过 DSH 的 Client Slots 挂载，不修改 DSH 本体。
- 颜色只使用 `--dsw-*` 主题变量，文案走 `ctx.locale`，焦点与键盘行为跟随宿主。
- 每个插件保持自包含，便于单独复制到 profile 目录安装。

## 许可

[MIT](./LICENSE)
