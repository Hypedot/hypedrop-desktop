"""The two checks before 1.8.4 is published. A1: update for one user, A2: for all users, B: processor use without a graphics card."""
import json, shutil, sys, time, traceback, subprocess, base64
import vmlib
from tests import *
import tests
from scenarios import approve, switch_to
KIND = sys.argv[1]
KEY = 'sb-tleofeyinfkwdlcfwhtx-auth-token'
EXE183 = 'hd183.exe'; EXE184 = 'installers/Bragbolt-1.8.4-test.exe'
b64 = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
# A stand-in for the sign-in. Its server is blocked in this VM, so it never reaches the real one.
USER = {'id': '00000000-0000-4000-8000-000000000184', 'aud': 'authenticated', 'role': 'authenticated', 'email': 'vm-test@example.invalid', 'user_metadata': {'full_name': 'VmTester', 'name': 'VmTester'}, 'app_metadata': {'provider': 'discord'}, 'created_at': '2027-01-01T00:00:00Z', 'updated_at': '2027-01-01T00:00:00Z'}
END = int(time.time()) + 30 * 86400
SESSION = {'access_token': b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': USER['id'], 'exp': END, 'role': 'authenticated', 'aud': 'authenticated'}) + '.bm90LXJlYWw', 'token_type': 'bearer', 'expires_in': 30 * 86400, 'expires_at': END, 'refresh_token': 'not-real', 'user': USER}
LOOK = "JSON.stringify({session: localStorage.getItem('" + KEY + "'), guest: localStorage.getItem('hd_guest'), keys: Object.keys(localStorage).sort(), signInShown: /sign in|log in/i.test(document.body.innerText), nameShown: document.body.innerText.includes('VmTester'), text: document.body.innerText.slice(0,500)})"

def find(vm):
    return vm.ps(r"gci 'C:\Users\Player\AppData\Local\Programs\*\HypeDrop.exe','C:\Users\Player\AppData\Local\Programs\*\Bragbolt.exe','C:\Program Files\HypeDrop\HypeDrop.exe','C:\Program Files\Bragbolt\Bragbolt.exe' -ea 0 | % FullName").splitlines()
def entries(vm, t):
    note(t, 'apps on this PC\n    ' + vm.ps(r"""New-PSDrive HKU Registry HKEY_USERS -ea 0 | Out-Null
'Entries: ' + ((gci HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall, HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall, HKU:\*\Software\Microsoft\Windows\CurrentVersion\Uninstall -ea 0 | ? { (gp $_.PSPath).DisplayName -match '^(Bragbolt|HypeDrop)' } | % { "$((gp $_.PSPath).DisplayName) [$((gp $_.PSPath).DisplayVersion)] key $($_.PSChildName)" }) -join ', ')
'Programs: ' + ((gi C:\Users\Player\AppData\Local\Programs\*, 'C:\Program Files\HypeDrop', 'C:\Program Files\Bragbolt' -ea 0 | ? Name -match 'hype|brag' | % FullName) -join ', ')
'Data: ' + ((gi C:\Users\Player\AppData\Roaming\hypedrop-desktop, C:\Users\Player\AppData\Roaming\bragbolt -ea 0 | % FullName) -join ', ')
'Shortcuts: ' + ((gci C:\Users\Public\Desktop, C:\Users\Player\Desktop, 'C:\ProgramData\Microsoft\Windows\Start Menu\Programs', 'C:\Users\Player\AppData\Roaming\Microsoft\Windows\Start Menu\Programs' -Filter *.lnk -ea 0 | ? Name -match 'hype|brag' | % FullName) -join ', ')""").replace('\r', '').replace('\n', '\n    '))
def start_windows(disk, base):
    overlay(disk, base); offer(None); return boot(disk)
def as_player(vm, disk):
    vm.ps(f"""$k='HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon'; sp $k AutoAdminLogon '1'; sp $k DefaultUserName 'Player'; sp $k DefaultPassword '{PASSWORD}'; sp $k DefaultDomainName 'UACTEST'; rp $k AutoLogonCount -ea 0
netsh interface portproxy add v4tov4 listenport=9333 listenaddress=0.0.0.0 connectport=9222 connectaddress=127.0.0.1 | Out-Null
New-NetFirewallRule -DisplayName dbg -Direction Inbound -Protocol TCP -LocalPort 9333 -Action Allow -Profile Any | Out-Null""")
    vm.shutdown(); vm = boot(disk)
    assert until(lambda: 'Player' in vm.ps("(Get-CimInstance Win32_Process -Filter \"Name='explorer.exe'\" | % { (Invoke-CimMethod -InputObject $_ -MethodName GetOwner).User }) -join ','"), 240, 3), 'Player did not sign in'
    time.sleep(30); vm.key('esc'); return vm
def install(vm, file, everyone):
    shutil.copy(file, FEED / 'setup.exe'); shutil.copy('vm/watch.ps1', FEED / 'watch.ps1'); shutil.copy('clip.mp4', FEED / 'clip.mp4')
    vm.ps(f"iwr {HOST}/setup.exe -OutFile C:\\Users\\Public\\setup.exe -UseBasicParsing", timeout=300)
    if everyone: vm.ps("Start-Process C:\\Users\\Public\\setup.exe -ArgumentList '/S','/allusers' -Wait", timeout=400)
    else:
        run_as(vm, 'Player', r'C:\Users\Public\setup.exe', '/S /currentuser', name='install')
        until(lambda: vm.ps("(Get-ScheduledTask install).State") != 'Running', 300, 3)
    time.sleep(4); found = find(vm); assert len(found) == 1, f'installed: {found}'; return found[0]
def record(vm, t, js, keys, seconds=12):
    before = len(json.loads(js("(async()=>JSON.stringify((await electronAPI.listLibrary()).clips))()")))
    vm.key(*keys); time.sleep(seconds); vm.photo(f'{t}-recording'); vm.key(*keys)
    clips = until(lambda: (lambda c: c if len(c) > before else None)(json.loads(js("(async()=>JSON.stringify((await electronAPI.listLibrary()).clips))()"))), 60, 3)
    if not clips: note(t, 'no new recording after 60 s: ' + str(js("document.body.innerText.slice(0,700)"))); vm.photo(f'{t}-no-recording'); return
    c = next((c for c in clips if c['title'] != 'My recognizable clip'), clips[0])
    plays = js("new Promise(d=>{const v=document.createElement('video');v.muted=true;v.onloadeddata=()=>d(v.videoWidth+'x'+v.videoHeight+' '+v.duration.toFixed(1)+' s');v.onerror=()=>d('does not play');setTimeout(()=>d('does not play in time'),15000);v.src='file:///'+" + json.dumps(c['filePath'].replace('\\', '/')) + "})")
    note(t, f"new recording {c['filePath']} plays: {plays}"); vm.photo(f'{t}-recorded')

def check_a(everyone):
    t = 'A2' if everyone else 'A1'; disk = f'{t}.qcow2'
    vm = as_player(start_windows(disk, 'base.qcow2'), disk)
    try:
        vm.ps("Add-Content C:\\Windows\\System32\\drivers\\etc\\hosts \"`n0.0.0.0 tleofeyinfkwdlcfwhtx.supabase.co\"; ipconfig /flushdns | Out-Null")
        exe = install(vm, EXE183, everyone); note(t, 'published 1.8.3 installed in ' + exe)
        vm.ps(f"Set-Content '{exe.rsplit(chr(92), 1)[0]}\\resources\\app-update.yml' \"provider: generic`nurl: {HOST}`nupdaterCacheDirName: hypedrop-desktop-updater\" -Encoding Ascii")
        run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(8)
        js("""(async()=>{ localStorage.setItem('hypedrop_seen_welcome','true'); localStorage.removeItem('hd_guest'); localStorage.setItem('""" + KEY + "'," + json.dumps(json.dumps(SESSION)) + """);
 localStorage.setItem('hd_recording_quality', JSON.stringify({...JSON.parse(localStorage.getItem('hd_recording_quality')||'{}'), fps:30, testMark:'quality'}));
 localStorage.setItem('hd_audio_settings', JSON.stringify({...JSON.parse(localStorage.getItem('hd_audio_settings')||'{}'), pushToTalk:true, testMark:'microphone'}));
 localStorage.setItem('hd_countdown','false'); localStorage.setItem('hd_clipping_active','false'); localStorage.setItem('hd_profile_accent','violet'); localStorage.setItem('hd_auto_clips','false'); localStorage.setItem('discordHandle','vm-test-player');
 await electronAPI.setHotkey('record','Control+Shift+F7'); })()""")
        time.sleep(20); close_app(vm)
        (FEED / 'library.json').write_text(json.dumps([{'id': '1', 'title': 'My recognizable clip', 'filePath': 'C:\\Users\\Player\\Videos\\My test clips\\mine.mp4', 'durationSec': 5, 'createdAt': '2027-01-01T00:00:00.000Z', 'favorite': True}]))
        vm.ps(f"""$d='C:\\Users\\Player\\AppData\\Roaming\\hypedrop-desktop'; $f='C:\\Users\\Player\\Videos\\My test clips'; mkdir $f -Force | Out-Null; iwr {HOST}/clip.mp4 -OutFile "$f\\mine.mp4" -UseBasicParsing
$s = gc "$d\\hypedrop-settings.json" -Raw | ConvertFrom-Json; $s | Add-Member clipsLocation $f -Force; [IO.File]::WriteAllText("$d\\hypedrop-settings.json", ($s | ConvertTo-Json -Depth 9))
iwr {HOST}/library.json -OutFile "$f\\library.json" -UseBasicParsing; icacls $f /grant 'Player:(OI)(CI)F' /T | Out-Null""")
        GET = "JSON.stringify(Object.fromEntries(Object.entries(localStorage)))"
        run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(12); was = js(READ); store = json.loads(js(GET)); look = json.loads(js(LOOK)); vm.photo(f'{t}-before')
        note(t, 'before ' + json.dumps(was)); note(t, f"signed in before: session {bool(look['session'])}, name shown {look['nameShown']}, text {look['text']!r}"); entries(vm, t); close_app(vm)
        vm.ps('Unregister-ScheduledTask start-Player -Confirm:$false')
        # The real updater of 1.8.3 finds, downloads and starts the final installer.
        if everyone: ok = start_update(vm, t, exe, '1.8.4'); assert ok, 'no permission prompt'; approve(vm, t)
        else:
            offer('1.8.4'); watch(vm); vm.key('meta_l', 'd'); time.sleep(2); t0 = guest_time(vm); open_icon(vm, exe); time.sleep(5)
            if not processes(vm): open_icon(vm, exe)
            shown = until(lambda: next((tt - t0 for tt, x in windows(vm) if 'Bragbolt ' in x and big(x)), None), 300); note(t, f'Bragbolt open {shown and round(shown, 1)} s after opening HypeDrop'); time.sleep(8); vm.photo(f'{t}-updated'); timeline(vm, t)
        time.sleep(75); new = find(vm); note(t, f'programs after the update: {new}'); entries(vm, t)
        note(t, 'old download folder still there: ' + vm.ps('Test-Path C:\\Users\\Player\\AppData\\Local\\hypedrop-desktop-updater'))
        offer(None); close_app(vm)
        for round_ in ('first look', 'after closing and opening again'):
            run_as(vm, 'Player', new[0], DEBUG); js = page(120); time.sleep(12); now = js(READ); after = json.loads(js(GET)); look = json.loads(js(LOOK)); vm.photo(f"{t}-{round_.replace(' ', '-')}")
            note(t, f'{round_}: ' + json.dumps(now))
            note(t, f'{round_}: ' + ', '.join(f"{k} {'same' if now.get(k) == was.get(k) else 'DIFFERENT'}" for k in ['hotkeys', 'folder', 'quality', 'audio', 'countdown', 'name', 'clips', 'clipOpens']))
            note(t, f"{round_}: sign-in data {'same' if after.get(KEY) and json.loads(after[KEY])['access_token'] == SESSION['access_token'] else 'DIFFERENT'}, name shown {look['nameShown']}, guest {look['guest']}, text {look['text']!r}")
            note(t, f'{round_}: saved values that changed or are gone: ' + str([k for k in store if after.get(k) != store[k]]) + ', new: ' + str([k for k in after if k not in store]))
            if round_ != 'first look': record(vm, t, js, ('ctrl', 'shift', 'f7'))
            close_app(vm)
    except Exception as e: note(t, 'SCRIPT PROBLEM ' + repr(e)[:600]); traceback.print_exc(); vm.photo(f'{t}-problem'); entries(vm, t); raise
    finally:
        if vm.process.poll() is None: vm.kill()

USE = r"""$f = { $r=@{}; Get-Process -ea 0 | % { $g = if ($_.ProcessName -match '^(Bragbolt|HypeDrop)$') {'app'} elseif ($_.ProcessName -eq 'dwm') {'dwm'} elseif ($_.ProcessName -in 'Idle') {'idle'} else {'rest'}; $r[$g] += [double]$_.CPU }; $r }
$a = & $f; $w=[Diagnostics.Stopwatch]::StartNew(); Start-Sleep SECONDS; $b = & $f; $s=$w.Elapsed.TotalSeconds
'app {0:N2}, Windows drawing {1:N2}, other programs {2:N2} cores; app memory {3:N0} MB' -f (($b.app-$a.app)/$s), (($b.dwm-$a.dwm)/$s), (($b.rest-$a.rest)/$s), ((Get-Process Bragbolt,HypeDrop -ea 0 | measure PrivateMemorySize64 -Sum).Sum/1MB)"""
def check_b(version, file, name):
    t = f'B-{version}'; disk = f'{t}.qcow2'; vm = as_player(start_windows(disk, 'base.qcow2'), disk)
    use = lambda what, seconds=30: note(t, f'{what}: ' + vm.ps(USE.replace('SECONDS', str(seconds)), timeout=seconds + 90))
    try:
        exe = install(vm, file, False)
        vm.ps(f"Set-Content '{exe.rsplit(chr(92), 1)[0]}\\resources\\app-update.yml' \"provider: generic`nurl: {HOST}`nupdaterCacheDirName: none\" -Encoding Ascii")
        note(t, vm.ps("$c=Get-CimInstance Win32_Processor; $v=gp 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'; \"$($c[0].Name), $($c[0].NumberOfLogicalProcessors) logical processors, $([math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)) GB, graphics: $((Get-CimInstance Win32_VideoController).Name -join ', '), Windows $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)\""))
        run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(5)
        js("localStorage.setItem('hypedrop_seen_welcome','true');localStorage.setItem('bragbolt_seen_welcome','true');localStorage.setItem('hd_guest','1');localStorage.setItem('hd_countdown','false')"); time.sleep(15); close_app(vm)
        time.sleep(90); use('app closed')
        run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(60); vm.click(700, 790); time.sleep(5)
        HOW = "JSON.stringify({version: document.title, page: document.documentElement.className, focus: document.hasFocus(), moving: document.getAnimations().filter(a=>a.playState==='running').length, capture: localStorage.getItem('hd_clipping_active'), webgl: (()=>{try{const g=document.createElement('canvas').getContext('webgl');const i=g&&g.getExtension('WEBGL_debug_renderer_info');return g?g.getParameter(i?i.UNMASKED_RENDERER_WEBGL:g.RENDERER):'none'}catch(e){return String(e)}})()})"
        note(t, 'page: ' + js(HOW)); vm.photo(f'{t}-front'); use('open in front, idle'); use('open in front, idle, again')
        if version == '1.8.4':
            js("document.documentElement.classList.remove('still-name')"); time.sleep(3); note(t, 'name moving: ' + js(HOW)); use('same with the name moving (as before PR 27)'); js("document.documentElement.classList.add('still-name')")
        run_as(vm, 'Player', 'notepad.exe', name='notes'); time.sleep(10); note(t, 'other window: ' + js(HOW)); vm.photo(f'{t}-behind'); use('behind another window')
        vm.ps('Get-Process notepad -ea 0 | Stop-Process -Force'); js('electronAPI.minimizeWindow()'); time.sleep(5); vm.photo(f'{t}-minimized'); use('minimised')
        js('electronAPI.closeWindow()'); time.sleep(6); note(t, 'after closing to the tray: ' + str(processes(vm))); vm.photo(f'{t}-tray'); use('in the tray')
        close_app(vm); run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(45)
        vm.key('f8'); time.sleep(8); vm.photo(f'{t}-recording-shown'); note(t, 'recording: ' + str(js("(document.body.innerText.match(/Stop[^\\n]*|Recording[^\\n]*/gi)||[]).slice(0,5).join(' | ')"))); use('while recording the 1280x800 screen', 30); vm.key('f8'); time.sleep(30)
        clips = json.loads(js("(async()=>JSON.stringify((await electronAPI.listLibrary()).clips))()")); note(t, 'recordings: ' + json.dumps(clips)[:600])
        if clips: note(t, 'it plays: ' + str(js(READ)['clipOpens']))
        vm.photo(f'{t}-recorded')
        if version == '1.8.4':
            close_app(vm); run_as(vm, 'Player', exe); time.sleep(40); switch_to(vm, 'Player2', t); use('the app left open by a user who is switched away', 30)
    except Exception as e: note(t, 'SCRIPT PROBLEM ' + repr(e)[:600]); traceback.print_exc(); vm.photo(f'{t}-problem'); raise
    finally:
        if vm.process.poll() is None: vm.kill()

subprocess.check_call('ffmpeg -loglevel error -y -f lavfi -i testsrc=size=640x360:rate=30 -f lavfi -i sine=440 -t 5 -c:v libx264 -pix_fmt yuv420p -c:a aac clip.mp4', shell=True)
subprocess.check_call('curl -fsSL -o hd183.exe https://github.com/Hypedot/hypedrop-desktop/releases/download/v1.8.3/HypeDrop-Setup.exe', shell=True)
assert sha512('hd183.exe') == SHA_183
log(open('installers/SHA256.txt').read())
if KIND == 'A1': check_a(False)
elif KIND == 'A2': check_a(True)
else:
    vmlib.SIZE = ('2', '4G')
    check_b('1.8.3', EXE183, 'HypeDrop') if KIND == 'B183' else check_b('1.8.4', EXE184, 'Bragbolt')
