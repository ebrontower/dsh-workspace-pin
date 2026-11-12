# dsh-workspace-pin

中文 | [English](#english)

DeepSeek Harness 工作区置顶插件，效果接近官方的会话置顶。

- 鼠标悬停在工作区行上，右侧出现图钉按钮，点击置顶；已置顶的工作区右侧常驻实心图钉，点击取消置顶。
- 工作区右键菜单里也有「置顶工作区 / 取消置顶工作区」。
- 置顶的工作区排在最前面，最近置顶的在最上面；置顶组和其余工作区各自仍可拖动排序。

顺序通过 DSH 原生的工作区排序接口写入，重启后保留。DSH 没有记录工作区置顶的地方，所以“哪些工作区被置顶”保存在浏览器本地（localStorage），不会跨浏览器或设备同步。

## 安装

在插件市场搜索 `dsh-workspace-pin`，或：

```sh
dsh plugin --profile <profile> add https://github.com/ebrontower/dsh-workspace-pin/releases/latest/download/dsh-workspace-pin.tgz
```

在 DSH 0.2.2-rc.1 桌面版上测试过。

---

## English

Workspace pinning for DeepSeek Harness, close to how the built-in session pin works.

- Hover a workspace row to show a pin button on its right; click to pin. Pinned workspaces keep a filled pin on the right; click it to unpin.
- The workspace context menu also has "Pin workspace / Unpin workspace".
- Pinned workspaces stay at the top, most recently pinned first; both the pinned block and the rest can still be reordered by dragging.

The order is written through DSH's own workspace reorder API and survives restarts. DSH has no place to record workspace pins, so the set of pinned workspaces is kept in the browser's localStorage and does not sync across browsers or devices.

Install from the plugin market (search `dsh-workspace-pin`) or with the command above. Tested on DSH 0.2.2-rc.1 (desktop).

## License

MIT
