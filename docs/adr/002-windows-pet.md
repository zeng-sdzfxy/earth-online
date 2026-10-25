# P001 Windows 桌宠技术验证

日期：2026-10-24，2026-10-25验证更新。状态：待人工验收。起点：1e26a05。

结果：221项测试及真实Electron19/20项检查通过。本机单屏150%实测发现288DIP窗口回读289DIP，补失败回归并加入2DIP边界留量；实际多屏/其他物理DPI/休眠仍待实测。Windows UI工具初始化失败，原生对象/回调与渲染像素检查不等于鼠标级操作验收。最终限制及证据以HANDOFF/TEST_REPORT顶部P001为准。

选择独立 Electron 主进程与本地静态渲染器，复用现有 Node 开发环境。透明、无边框、固定尺寸、置顶窗口承载原创全息星球；托盘负责显示、隐藏、移至屏幕和退出。只读主服务 health，固定打开正式浏览器入口；不访问 SQLite、模型凭证、聊天、记忆或业务 API，不复制业务状态。P002 动画/右键业务菜单、P003 提醒/自启动、P004 对话/授权、P005 更新均不在本次范围。

位置使用 Electron screen 的 DIP 坐标，不将 scaleFactor 再乘到坐标。保存 version/x/y 到独立桌宠位置文件；启动、显示器变化、DPI/工作区变化和 resume 时投影回最近工作区，支持负坐标，避开任务栏，损坏文件回退默认位置。关闭窗口退出进程；隐藏必须可通过托盘恢复。单实例避免重复桌宠。位置保存失败可继续使用但必须提示，不能报告已保存。

安全边界：本地静态资源、严格 CSP、sandbox/contextIsolation 开启、nodeIntegration 关闭；preload 仅暴露固定控制及脱敏状态，主进程核验 IPC 来源及动作白名单。禁止导航、弹窗与权限请求；不向远程页面暴露 preload。health 固定 loopback 地址、无凭证、超时且不跟随重定向；浏览器跳转固定地址。默认不启用开机启动。

验证：先运行位置/多屏/DPI/损坏文件/状态/动作边界红测，再实现。原生 smoke 验透明 alpha、真实窗口与托盘、隐藏恢复、越界恢复、独立位置文件、IPC 安全配置、离线恢复和退出；原生 UI 实测拖动与菜单，保留日志/截图。多显示器热插拔、实际不同 DPI 和物理休眠仅有当前硬件现场验证才可称通过；模拟事件与合成坐标不代替真机验收。完整既有单元测试、构建、格式、文档检查继续运行。

参考：[Electron screen](https://www.electronjs.org/docs/latest/api/screen/)、[透明窗口限制](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles)、[安全指南](https://www.electronjs.org/docs/latest/tutorial/security)。Electron 增加 Chromium 运行体积；此阶段提供源码启动和本机可运行预览，独立安装包、签名与自动更新后续另评估。
