# Runs once, as Admin, at the first sign-in.
$policies = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows'
New-Item "$policies\WindowsUpdate\AU" -Force | Out-Null
Set-ItemProperty "$policies\WindowsUpdate\AU" NoAutoUpdate 1 -Type DWord
New-Item "$policies\OOBE" -Force | Out-Null
Set-ItemProperty "$policies\OOBE" DisablePrivacyExperience 1 -Type DWord
New-Item "$policies\Personalization" -Force | Out-Null
Set-ItemProperty "$policies\Personalization" NoLockScreen 1 -Type DWord
Set-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System EnableFirstLogonAnimation 0 -Type DWord
# Remote control for the test script. It does not change how the permission prompt works.
Set-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System LocalAccountTokenFilterPolicy 1 -Type DWord
powercfg /x monitor-timeout-ac 0; powercfg /x standby-timeout-ac 0; powercfg /h off
foreach ($name in 'Player','Player2') {
  New-LocalUser $name -Password (ConvertTo-SecureString 'Test-1234' -AsPlainText -Force) -PasswordNeverExpires | Out-Null
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $name
}
Set-LocalUser Admin -PasswordNeverExpires $true
Enable-PSRemoting -Force -SkipNetworkProfileCheck
Set-Item WSMan:\localhost\Shell\MaxMemoryPerShellMB 2048
New-NetFirewallRule -DisplayName 'test remote' -Direction Inbound -Protocol TCP -LocalPort 5985 -Action Allow -Profile Any | Out-Null
'ready' | Set-Content C:\ready.txt
