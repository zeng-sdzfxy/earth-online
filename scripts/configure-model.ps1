param([string]$CredentialPath)
$ErrorActionPreference = 'Stop'
if (-not $CredentialPath) { $CredentialPath = Join-Path $PSScriptRoot '../.data/owner-model.dpapi' }
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = [System.Windows.Forms.Form]::new()
$form.Text = '地球 Online · 项目所有者配置'
$form.Size = [System.Drawing.Size]::new(560,310)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.TopMost = $true
$form.ShowInTaskbar = $true
$form.Add_Shown({ $form.Activate(); $form.BringToFront() })
$intro = [System.Windows.Forms.Label]::new()
$intro.Text = '统一系统大脑：DeepSeek V4.1 Flash（北京）' + [Environment]::NewLine + '只需所有者配置一次。凭证将由当前 Windows 用户加密保存，宿主无需设置。'
$intro.Location = [System.Drawing.Point]::new(24,22)
$intro.Size = [System.Drawing.Size]::new(500,55)
$input = [System.Windows.Forms.TextBox]::new()
$input.UseSystemPasswordChar = $true
$input.Location = [System.Drawing.Point]::new(24,90)
$input.Size = [System.Drawing.Size]::new(490,28)
$input.AccessibleName = '项目所有者的模型密钥'
$status = [System.Windows.Forms.Label]::new()
$status.Text = '输入你的模型密钥；不要粘贴到聊天、代码或宿主界面。'
$status.Location = [System.Drawing.Point]::new(24,135)
$status.Size = [System.Drawing.Size]::new(490,45)
$save = [System.Windows.Forms.Button]::new()
$save.Text = '验证并加密保存'
$save.Location = [System.Drawing.Point]::new(315,195)
$save.Size = [System.Drawing.Size]::new(200,35)
$save.Add_Click({
  if ($input.Text.Trim().Length -lt 10) { $status.Text = '请输入有效的模型密钥。'; return }
  $save.Enabled = $false
  $status.Text = '正在连接验证，请等待…'
  $form.Refresh()
  try {
    $candidate = $input.Text.Trim()
    $body = @{ model='deepseek-v4.1-flash'; messages=@(@{role='user'; content='Reply OK.'}); max_tokens=8; enable_thinking=$false } | ConvertTo-Json -Depth 5
    $null = Invoke-RestMethod -Method Post -Uri 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions' -Headers @{Authorization=('Bearer ' + $candidate)} -ContentType 'application/json' -Body $body -TimeoutSec 90
    $cipher = ConvertTo-SecureString $candidate -AsPlainText -Force | ConvertFrom-SecureString
    $folder = Split-Path -Parent ([System.IO.Path]::GetFullPath($CredentialPath))
    $null = New-Item -ItemType Directory -Force -Path $folder
    [System.IO.File]::WriteAllText([System.IO.Path]::GetFullPath($CredentialPath),$cipher,[System.Text.Encoding]::UTF8)
    $input.Clear()
    $candidate = $null
    $cipher = $null
    $status.Text = '连接成功，已加密保存。系统会自动加载，可关闭此窗口。'
    $save.Text = '已保存'
  } catch {
    $status.Text = '验证失败。请检查密钥、网络与模型额度后重试。'
    $save.Enabled = $true
  }
})
$form.Controls.AddRange(@($intro,$input,$status,$save))
$null = $form.ShowDialog()
