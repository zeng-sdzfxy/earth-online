param([switch]$List, [string]$RenderPath)
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$synth = $null
try {
  Add-Type -AssemblyName System.Speech
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  if ($List) {
    $voices = @($synth.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { [pscustomobject]@{name=$_.VoiceInfo.Name;culture=$_.VoiceInfo.Culture.Name} })
    [Console]::WriteLine((ConvertTo-Json -InputObject $voices -Compress))
  } else {
    $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
    if ($request.text -isnot [string] -or $request.text.Length -gt 240 -or $request.text.Length -lt 1) { throw 'Invalid speech text' }
    $voice = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Name -eq $request.voice -and $_.VoiceInfo.Culture.Name -like 'zh*' })
    if ($voice.Count -ne 1) { throw 'Chinese voice unavailable' }
    $synth.SelectVoice($voice[0].VoiceInfo.Name)
    $synth.Volume = 65
    $synth.Rate = 0
    if ($RenderPath) { $synth.SetOutputToWaveFile($RenderPath) } else { $synth.SetOutputToDefaultAudioDevice() }
    [Console]::WriteLine('{"event":"start"}')
    [Console]::Out.Flush()
    $synth.Speak([string]$request.text)
    [Console]::WriteLine('{"event":"end"}')
  }
} catch { [Console]::WriteLine('{"event":"error"}'); exit 2 }
finally { if ($synth) { $synth.Dispose() } }
