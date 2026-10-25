# P001 Windows 桌宠技术验证

## 2026-10-25 角色下方输入与全息投影

用户反馈独立聊天窗不符合预期，要直接在角色下方输入、回答在左/右上。保留轻量输入条与单次上下文选择，不恢复旧名称/服务状态大面板；历史窗改辅助入口。复用P004控制器/session，按请求所属窗口取消，避免关闭辅助窗误停角色生成。没有因此接入任务发布/记忆或工具权限。

回答选择CSS柔边全息卡片+细光晕，不新增图片生成/远程素材。使用独立透明不可聚焦/鼠标穿透窗口：单一角色窗口的overflow会裁掉外侧气泡，直接扩大角色透明矩形又会增加桌面鼠标拦截区域。独立投影以DIP/规范尺寸算右上/左上/工作区，不反馈原生回读尺寸；只读preload和CSP，不能执行模型输出。短暂显示而非常驻面板，长文前240字/完整历史范围沿用原规则。

283逻辑测试、完整原生112/109通过；回车未触发默认提交的真实原生失败后改明确keydown/组合态保护。程序化Return不替代真实中文IME、多屏热插拔或本人审美体验；本轮未新增真实模型调用。

## 2026-10-25 P004 最小用途真实对话

不复用主站command路由：它读取画像/记忆，且关键词可发布任务，超出白龙单纯对话权限。本轮复用provider/语气/归档/历史与计量，另建不具备业务写能力的PetChatService。白龙上下文默认空，单次选择才附当前白龙最近12条；主站上下文排除pet来源，读取/提取长期记忆与工具不开放。来源保存在原metadata，无schema迁移。requestKey使用有限进程缓存，未知retry拒绝，避免把内存幂等伪装成跨重启持久保证。

本地独立沙箱聊天窗+专用最小preload，独立临时登录session+固定白名单；不借用任务Cookie，不把密码/模型凭据传入聊天renderer。模型文本使用textContent，不渲染HTML/工具动作。完整回答才能朗读，本地240字上限明确显示，原角色待机仍无控制面板；聊天窗按视口分配历史滚动区，输入可见，保留简洁紫灰配色与用户原形象，不生成新素材。

仅真实模型一次合成验证；其他测试mock，未运行外部GitHub桌宠或扩大其权限。语义质量/账单准确度/多屏与真实开机均不能据此签收。

## 2026-10-25 P003 动态反馈、本机语音与任务提醒

用户确认本机语音+气泡和今日未完成任务提醒时段/频率。当前网格变形比原CSS整体位移更明显：共用motion-model按头部/头发/翼/尾区域赋权，mesh WebGL绘制，30fps上限、脚部稳定、暂停/隐藏停调度，失败退img；点头/歪头/伸展/招手与说话口型可取消。当前仍单张立绘/表情帧的分区网格，不声称Live2D物理骨骼。

语音选Windows本地System.Speech/Huihui，免云服务与额外外发用途。固定脚本通过stdin接纯文本，结束/取消按序列忽略迟到事件；气泡不依赖声卡成功。提醒由主进程每分钟调度，但仅冷却满一小时后只读新鲜今日投影；去重只存ID/日期/时间。原账号登录独立内存session+固定白名单，重启重连；不复制浏览器认证，不新建独立todo库。主动开机启动选项仅本人菜单切换，测试stub未修改系统。

GitHub已核对源文件/固定提交，未运行这些外部项目，未复制代码/角色包：

- [TonyNa-code/desktop-pet speech-text.js](https://github.com/TonyNa-code/desktop-pet/blob/f3d2f53480acfc9ff1032d54800085818da903b2/src/speech-text.js)：参考动作/语音分离、可中断、本机语音失败仍保留文本的组织方式；本项目采用固定Windows SAPI与现有权限边界。
- [Yanchen-J/DesktopPetLive2D reminders.js](https://github.com/Yanchen-J/DesktopPetLive2D/blob/dc4f70111177f760ddf6027b7aaba6ca7417cd3a/main/reminders.js)：参考提醒定时器/去重与互动的分离；不采用其独立todo数据或更广桌面感知，不迁入第三方Live2D资产。
- [LorisYounger/VPet](https://github.com/LorisYounger/VPet)：阅读项目说明了解丰富状态方向，当前仅完成明确范围内的少量动作，无运行/兼容性结论。

口型素材`desktop/pet/assets/white-dragon-talk-v1.png`，1024×1536 RGBA，内置image_gen编辑原white-dragon-v1.png、transparent_background=true，生成原件保留。正常使用只读本地PNG，无运行时模型调用。完整提示词：

> Edit this exact transparent full-body adult white dragon woman asset into one speaking-mouth animation frame. Preserve EXACT same 1024x1536 canvas, scale, position, body pose, head angle, hair strands, violet eyes, horns, wings, white and lavender dress, tail, hands and feet. Change ONLY her MOUTH: gently open it a little in a natural mid-speech 'ah' shape, clearly visible but tasteful, no exaggerated expression, no tongue sticking out. Her violet eyes stay open and friendly. This image alternates with the original for a desktop pet speaking animation, so the entire illustration except the mouth must remain aligned as closely as possible. One character only, no new pose, no text, no scene or floor, no glow. Preserve genuine transparent background alpha. Output only the complete full-body PNG frame.

验证边界：257测试、原生61/57、桌面/手机两组连接UI通过；真实SAPI合成WAV非零，但没有播放音箱或物理开机。用户听感/动作审美/真实等待和睡眠/多屏与长期性能仍待验收，P004自由AI对话和P005未交付。以下记录按时间保留。

## 2026-10-25 P002 动态与交互

用户明确要求动态、可交互，当前P002待人工验收。采用浏览器/测试共用纯状态机、二维表情帧和CSS微动，而非Live2D骨骼。呼吸/眨眼/招手/点击/闭目休息/唤醒/取消/暂停/减少动画，单定时器可取消，隐藏停播不补播；主进程光标差拖动、原生右键/键盘菜单、固定正式系统路由。只持久化本机motionEnabled，不引入业务数据、AI对话或自启动。231项测试与原生39/41项通过；原生自动输入/光标夹具不代替用户物理操作验收。

补充两张表情：desktop/pet/assets/white-dragon-blink-v1.png、white-dragon-wave-v1.png，均1024×1536RGBA。内置image_gen编辑原立绘，transparent_background=true、referenced_image_paths只含原white-dragon-v1.png；保留生成原件及既有立绘，不用Python编辑。正常运行只加载本地素材。完整提示词如下。

闭眼帧：

> Edit this exact transparent full-body adult white dragon woman illustration into ONE matching closed-eye animation frame. Preserve the EXACT canvas size, framing, scale, position, head/body silhouette, horns, hair, clothing, arms, wings, tail and feet, colors and line art of the supplied original. The ONLY change is that BOTH violet eyes are now gently fully closed, with fine curved eyelids, giving a peaceful relaxed expression. Keep the same small smile and identical head angle. This frame will be swapped over the original for blinking and closed-eye rest, so maintaining exact alignment is critical. Do not change the pose or redraw other body parts. Preserve the genuine transparent alpha outside the character; do not add backdrop, floor, shadow, glow, checkerboard, text or additional subjects. Output one full-body PNG character frame only.

招手帧：

> Create ONE matching greeting animation keyframe by editing this exact transparent full-body adult white dragon woman asset. Preserve the SAME 1024 by 1536 portrait canvas, same scale, head position, body position, feet, elegant adult proportions, white hair, violet eyes, ivory dragon horns, pale lavender wings, white scaled tail, white and lavender dress and fine anime line art. Change ONLY her greeting expression and the arm on the LEFT side of the image: raise that forearm so her open hand is beside her shoulder in a friendly relaxed small wave, five natural fingers, palm facing the viewer. Keep the other arm in its original pose. Give her a cheerful small smile and bright violet open eyes. Keep both feet and all horns, wing tips and tail complete and within the canvas. This will alternate with the original desktop-pet pose, so preserve alignment of the head, torso, legs and silhouette elsewhere as closely as possible. One character only, true transparent alpha outside the character; no scene, no background color or gradient, no floor shadow, no glow, no text, no UI, no borders or extra props. Polished anime game sprite, not chibi, not a child.

## 2026-10-25 外观反馈：白龙少女静态立绘

用户要求「二次元美女，参考抖音GPT二次元白龙形象」。搜索到的[GPT龙娘参考项目](https://github.com/ThomasXu2026/GPT_dragon_girl_pet)描述白发、紫瞳、龙角、浅紫龙翼与鳞尾，但没有确认用户所指的具体抖音视频。只采用这个宽泛视觉方向，未复制代码或第三方图片；使用内置imagegen生成原创成年女性正常比例全身图，真实透明RGBA保留，保存desktop/pet/assets/white-dragon-v1.png。正常桌宠只加载本地PNG，不联网取图、不启动图像生成或业务模型调用。

窗口260×440DIP，角色居中完整显示，控制区改为紫灰底/淡紫描边/浅字；原拖动/托盘/恢复/权限边界保持。当前静态立绘，P002动画状态/Live2D骨骼与P004角色对话没有因此完成。原生新增图片decode/无裁切检查，20/21项及221测试通过；具体形象相似度仍由用户体验反馈确认。

内置工具：image_gen，transparent_background=true，单张生成。完整生成提示词：

> Create a high quality transparent PNG full-body character asset for a Windows desktop pet, a beautiful clearly adult anime white dragon woman, normal elegant adult body proportions approximately seven heads tall, NOT chibi, NOT a child. Subject is centered and occupies 90 percent of the canvas height with complete horns, wing tips, tail and both feet visible and generous small transparent margin. Sophisticated Japanese anime game character illustration, precise graceful line work and soft clean cel shading. Long flowing silvery-white hair with subtle lavender shadows, violet eyes, elegant small ivory swept-back dragon horns, pointed ears, small delicate translucent pale-lavender dragon wings, a graceful white scaled dragon tail curling beside her ankle. Ivory white off-shoulder fantasy dress with refined lavender ribbon and restrained silver filigree, fitted bodice and flowing knee-length asymmetric skirt, elegant white ankle boots, tasteful fully clothed fantasy fashion, no cleavage emphasis. Relaxed standing pose with hips slightly angled and one hand extended gently at waist level as if greeting, calm confident friendly smile, face legible at desktop pet scale. A tiny lavender bow ornament at one temple and small amethyst brooch. Richly drawn hair, expressive face and clear silhouette. Inspired by the broad white-haired violet-eyed GPT dragon-girl visual idea seen on social media, but make an original character design, no logos or existing character insignia. Only ONE full-body character, no scene, no floor, no ground shadow, no text, no UI, no frame, no border, no sparkle particles detached far from the body, no checkerboard. The background must be truly transparent alpha, not white or colored. Portrait composition.

日期：2026-10-24，2026-10-25验证更新。状态：待人工验收。起点：1e26a05。

结果：221项测试及真实Electron19/20项检查通过。本机单屏150%实测发现288DIP窗口回读289DIP，补失败回归并加入2DIP边界留量；实际多屏/其他物理DPI/休眠仍待实测。Windows UI工具初始化失败，原生对象/回调与渲染像素检查不等于鼠标级操作验收。最终限制及证据以HANDOFF/TEST_REPORT顶部P001为准。

选择独立 Electron 主进程与本地静态渲染器，复用现有 Node 开发环境。透明、无边框、固定尺寸、置顶窗口承载原创全息星球；托盘负责显示、隐藏、移至屏幕和退出。只读主服务 health，固定打开正式浏览器入口；不访问 SQLite、模型凭证、聊天、记忆或业务 API，不复制业务状态。P002 动画/右键业务菜单、P003 提醒/自启动、P004 对话/授权、P005 更新均不在本次范围。

位置使用 Electron screen 的 DIP 坐标，不将 scaleFactor 再乘到坐标。保存 version/x/y 到独立桌宠位置文件；启动、显示器变化、DPI/工作区变化和 resume 时投影回最近工作区，支持负坐标，避开任务栏，损坏文件回退默认位置。关闭窗口退出进程；隐藏必须可通过托盘恢复。单实例避免重复桌宠。位置保存失败可继续使用但必须提示，不能报告已保存。

安全边界：本地静态资源、严格 CSP、sandbox/contextIsolation 开启、nodeIntegration 关闭；preload 仅暴露固定控制及脱敏状态，主进程核验 IPC 来源及动作白名单。禁止导航、弹窗与权限请求；不向远程页面暴露 preload。health 固定 loopback 地址、无凭证、超时且不跟随重定向；浏览器跳转固定地址。默认不启用开机启动。

验证：先运行位置/多屏/DPI/损坏文件/状态/动作边界红测，再实现。原生 smoke 验透明 alpha、真实窗口与托盘、隐藏恢复、越界恢复、独立位置文件、IPC 安全配置、离线恢复和退出；原生 UI 实测拖动与菜单，保留日志/截图。多显示器热插拔、实际不同 DPI 和物理休眠仅有当前硬件现场验证才可称通过；模拟事件与合成坐标不代替真机验收。完整既有单元测试、构建、格式、文档检查继续运行。

参考：[Electron screen](https://www.electronjs.org/docs/latest/api/screen/)、[透明窗口限制](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles)、[安全指南](https://www.electronjs.org/docs/latest/tutorial/security)。Electron 增加 Chromium 运行体积；此阶段提供源码启动和本机可运行预览，独立安装包、签名与自动更新后续另评估。
