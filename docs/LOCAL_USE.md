# 本机长期使用手册

## 2026-11-05 紧凑布局更新

已统一缩小各页面留白、卡片、装饰区与表单尺寸；刷新 http://127.0.0.1:3000/#dashboard 即可。已注册账号继续使用，本轮没有再次重置账号或修改数据。跨日服务已自动备份后恢复并保留运行；本次静态资源更新无需重启。下方2026-11-04清除旧账号的说明为历史操作。


正式schema v25，P006青绿侧栏已接入，待本人验收。正式入口：http://127.0.0.1:3000/#dashboard 。2026-11-04已按本人要求先验证完整备份再清除旧账号与个人记录；请自行重新注册昵称和新密码，从个人面板“填写初始调查”重新如实作答。原账号/密码和旧等级/余额不再有效，旧资料保留在清除前的本机备份中。五核心入口常驻，其他功能在更多功能/设置，原路由和等级门控保留。当前仅本机，未公开部署。手机布局验证不代表手机能访问本机127.0.0.1。

## 启动与停止

在 PowerShell 中进入项目目录：

```powershell
Set-Location 'D:\地球online'
python scripts/local_service.py status
python scripts/local_service.py start
python scripts/local_service.py stop
```

start 使用已经构建的静态页面和最新后端，不依赖Vite热更新；仅监听127.0.0.1。已运行时只读核对，不重复开服务。拒绝缺失数据库、待迁移数据库、缺失构建。启动前自动创建并验证SQLite备份；停止前同样先备份，核对登记PID与命令行才停止，不误杀其他Node服务。操作前请完成当前录入，停止中的未提交请求可能取消，SQLite已提交事务保留于数据库/WAL。下次启动自动恢复WAL，禁止手动删除WAL/SHM。

服务后台运行，关闭浏览器不停止；关机/睡眠期间不执行调度。本轮不修改Windows登录任务或系统电源设置；重启Windows后运行start。个人安排约30秒核对一次，也可点“核对今日安排”。只生成当天、不追补未运行的旧日。AI日任务仍需本人现有模型连接且主线确认，休息/暂停不发布新的AI任务；手动事件与已发任务保留。

本地运行状态 .data/local-runtime.json；日志 .data/local-service.log；运维审计 .data/operations.jsonl。不要将日志中的个人内容公开。状态工具不显示密码、token或原始业务内容。

## 日常备份与恢复

每日使用结束前、重要录入后，以及升级前运行：

```powershell
python scripts/local_service.py backup
```

自动写入 .data/backups 下唯一文件名，包含SQLite已提交WAL、账号密码hash、余额、任务、补录、历史和库内工单附件。先检查源库完整性/外键，再用SQLite online backup，在同一读快照比对各表逐行摘要，生成 .verified.json 证据。不会覆盖或自动删除旧备份。此为本地明文SQLite副本，限本机私有保管；建议定期用下面的加密工具另存到另一块盘。不要把 .data 或备份加入Git或公开目录。磁盘容量由本人定期检查，不自动清理任何历史。

明文恢复演练到新的空目录（把实际备份文件名代入）：

```powershell
python scripts/local_service.py restore 'D:\地球online\.data\backups\earth-online-TIMESTAMP.sqlite' 'D:\地球online\.data\restore-UNIQUE'
```

拒绝已存在目标目录；核对恢复库完整性、外键与逐行摘要，保留原账号密码。不会切换或覆盖正式数据库。需要实际切换时先停止服务、备份现库，再核对目标版本和恢复记录，由本人明确指定切换；禁止直接把旧库覆盖到运行中的正式库。恢复不重设密码；模型所有者凭证不在本轮复制范围，现有安全配置保持。模型用量库 .data/model-usage.sqlite 独立于业务库，需单独保管和备份，不代表完整账号资料恢复所必需。

完整加密备份及新目录恢复（交互输入独立备份密码，不写命令行）：

```powershell
node --import tsx scripts/recovery.ts backup .data/earth-online.sqlite 'D:\backup\earth-online-UNIQUE.eobackup'
node --import tsx scripts/recovery.ts inspect 'D:\backup\earth-online-UNIQUE.eobackup'
node --import tsx scripts/recovery.ts restore 'D:\backup\earth-online-UNIQUE.eobackup' '.data/restore-encrypted-UNIQUE'
```

备份密码12–256字，不是账号密码；遗失备份密码无法解密。本工具仍有64MiB业务库大小限制。个人JSON导出不含认证材料，不等同于可登录的完整恢复。

## 验收与维护边界

1. P006已按本人要求清除旧账号，请本人重新注册、填写真实初始调查，并核对个人面板的基础能力、币及简洁荣誉名称。不要用旧备份覆盖正在使用的新账号库；恢复旧档案须另行明确指定。
2. 随机事件默认关闭；自行选择频率/同意后抽取。报告选择自然周/月，工单检查步骤/预期/实际与私有附件。
3. 任务日志新建每周日常和指定日期支线，核对今日安排；按类型筛选，完成/撤销/归档。修改或暂停看明日起生效，今天任务保持。
4. 选择原任务与行动日期补录，看半奖取整、首次录入与每次事件时间；撤销扣回。币已用且不足时不能撤销，保持原状态；不允许补录切全奖。正式操作会写入本人真实记录，请只记录真实行动。
5. 运行status/backup，检查备份verified记录。恢复演练使用新目录，勿覆盖正式库。

建议定期检查磁盘、服务日志和备份验证状态；备份与服务健康不能替代本人内容/长期体验验收。暂无自动登录启动、系统服务管理器崩溃重启、异地自动备份；本轮不改凭证、CI或公开部署。不开职业/研究/模拟器/插件/多人新任务；完成当前收口后暂停。


## P004 更新后仍仅本机运行

周任务、自主行动与能力候选统一在 /#tasks；首次需自己填写每周预算后启用。暂停旧日程不等同于关闭周功能，周设置关闭后已发布本周任务仍可完成。

启动：python scripts/local_service.py start；关闭服务：python scripts/local_service.py stop；查看：python scripts/local_service.py status。关闭浏览器不停止服务。已经提交的账号/余额/任务/历史保存在 .data/earth-online.sqlite，不会因正常停止清空；停止前会先备份并验证。请等当前保存完成，未提交表单或正在进行的模型请求可能中断，不能保证断电或磁盘损坏不丢资料，因此保留备份和定期外存仍有必要。不要删除WAL/SHM或移动运行中的数据库。


## P005 多成长方向

刷新任务日志，在个人安排中勾选多个成长方向，点击“请AI建议练习点分配”，可再手动调整，合计须等于本次总练习点。自主行动先由AI评奖，再在候选中调整分配并确认；未完成任务可展开“查看/调整成长方向”。已完成或撤销过的任务冻结旧分配，日程修改只作用于未来实例。EXP/金币只发一次，补录仍半奖0练习；真实能力评分仍独立评估、本人确认。启动/关闭/备份命令不变，正常停止不清空已保存资料。
