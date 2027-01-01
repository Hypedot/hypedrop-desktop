import functools, hashlib, http.server, json, os, pathlib, shutil, subprocess, threading, time, urllib.request
import websocket
from vmlib import VM, RESULTS, PASSWORD, log
HOST = 'http://10.0.2.2:8123'
FEED = pathlib.Path('feed'); FEED.mkdir(exist_ok=True)
INSTALLERS = pathlib.Path('installers')
NET = 'user,id=n,hostfwd=tcp:127.0.0.1:5985-:5985,hostfwd=tcp:127.0.0.1:9333-:9333'
SHA_183 = 'x+s40Kpsv6MejOQe8t1sCj1z9iLULf+DWMDGf7iKF7mBjFmBdD7EnEdORiFbBnvakKUyENYyq0RgsLXvRLwiTw=='
import base64
report = []
def note(test, text): report.append(f'{test}: {text}'); log('##', test, '|', text); (RESULTS / 'notes.txt').write_text('\n'.join(report))

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', 8123), functools.partial(Quiet, directory=str(FEED))).serve_forever, daemon=True).start()

def sha512(p): return base64.b64encode(hashlib.sha512(pathlib.Path(p).read_bytes()).digest()).decode()
def offer(version):
    """The update the app finds. None: no update."""
    for f in ('latest.yml', 'Bragbolt-Setup.exe'): (FEED / f).unlink(missing_ok=True)
    if not version: return
    src = INSTALLERS / f'Bragbolt-{version}-test.exe'; shutil.copy(src, FEED / 'Bragbolt-Setup.exe'); h = sha512(src)
    (FEED / 'latest.yml').write_text(f'version: {version}\nfiles:\n  - url: Bragbolt-Setup.exe\n    sha512: {h}\n    size: {src.stat().st_size}\npath: Bragbolt-Setup.exe\nsha512: {h}\n')

def overlay(name, base):
    if os.path.exists(name): os.unlink(name)
    subprocess.check_call(['qemu-img', 'create', '-q', '-f', 'qcow2', '-b', base, '-F', 'qcow2', name])
    if os.path.exists(base + '.vars'): shutil.copy(base + '.vars', name + '.vars')
def boot(disk):
    for last in (False, True):
        vm = VM(disk, network=NET)
        try: vm.wait_ps(8); return vm
        except Exception as e:
            log('start problem', e)
            if vm.process.poll() is None: vm.kill()
            if last: raise

OLD = r'C:\Program Files\HypeDrop\HypeDrop.exe'; NEW = r'C:\Program Files\Bragbolt\Bragbolt.exe'
def run_as(vm, user, exe, args='', name=None):
    name = name or 'start-' + user
    a = f" -Argument '{args}'" if args else ''
    return vm.ps(f"""Register-ScheduledTask -TaskName '{name}' -Force -Action (New-ScheduledTaskAction -Execute '{exe}'{a}) -Principal (New-ScheduledTaskPrincipal -UserId '{user}' -LogonType Interactive -RunLevel Limited) -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -ExecutionTimeLimit 0 -MultipleInstances Parallel) | Out-Null
Start-ScheduledTask '{name}'; [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()""")
def watch(vm, user='Player'):
    vm.ps(f"irm {HOST}/watch.ps1 -OutFile C:\\Users\\Public\\watch.ps1; Remove-Item C:\\Users\\Public\\windows-{user}.txt -ea 0")
    run_as(vm, user, 'conhost.exe', r'--headless powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\Users\Public\watch.ps1', 'watch-' + user); time.sleep(4)
def windows(vm, user='Player'):
    lines = vm.ps(f'Get-Content C:\\Users\\Public\\windows-{user}.txt -ea 0').splitlines()
    return [(int(l.split('\t')[0]) / 1000, l.split('\t', 1)[1]) for l in lines if '\t' in l]
def guest_time(vm): return int(vm.ps('[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()')) / 1000
def big(text): return any(int(part.rsplit(' ', 1)[1].split('x')[0]) >= 900 for part in text.split('; ') if 'x' in part.rsplit(' ', 1)[-1] and part.rsplit(' ', 1)[-1][0].isdigit())
def processes(vm):
    out = vm.ps(r"""Get-CimInstance Win32_Process | ? { $_.Name -match '^(Bragbolt|HypeDrop)\.exe$' -and $_.CommandLine -notmatch '--type=' } | % { "$($_.Name) $($_.ProcessId) $((Invoke-CimMethod -InputObject $_ -MethodName GetOwner).User) session$($_.SessionId)" }""")
    return [l.split() for l in out.splitlines() if l]
def state(vm, test):
    out = vm.ps(r"""
$v = gp 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "Windows $($v.DisplayVersion) build $($v.CurrentBuild).$($v.UBR)"
'Installed: ' + ((gp HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*, HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* -ea 0 | ? DisplayName -match '^(Bragbolt|HypeDrop)' | % { "$($_.DisplayName) [$($_.DisplayVersion)]" }) -join ', ')
'Programs: ' + ((gci 'C:\Program Files\HypeDrop\*.exe','C:\Program Files\Bragbolt\*.exe' -ea 0 | % { "$($_.FullName) $($_.VersionInfo.ProductVersion)" }) -join ', ')
'Data folders: ' + ((gi C:\Users\*\AppData\Roaming\hypedrop-desktop, C:\Users\*\AppData\Roaming\bragbolt -Force -ea 0 | % FullName) -join ', ')
'Update files: ' + ((gci C:\Users\Player\AppData\Local\*-updater\pending\update-* -ea 0 | % { "$($_.FullName) = $(gc $_.FullName -ea 0)" }) -join ', ')
'Shortcuts: ' + ((gci C:\Users\Public\Desktop\*.lnk, C:\Users\*\Desktop\*.lnk -Force -ea 0 | % FullName) -join ', ')
'Related: ' + ((Get-Process consent, *-Setup*, Un_*, 'Uninstall*' -ea 0 | % { "$($_.ProcessName) $($_.Id) session$($_.SessionId)" }) -join ', ')
""")
    procs = processes(vm); note(test, 'state\n    ' + out.replace('\r', '').replace('\n', '\n    ') + '\n    Running: ' + (', '.join(' '.join(p) for p in procs) or 'nothing')); return procs
def prompt(vm, seconds=150):
    for end in iter(lambda: time.time(), None):
        if vm.ps("(Get-Process consent -ea 0 | measure).Count") not in ('0', ''): time.sleep(2.5); return True
        if (seconds := seconds - 2) < 0: return False
        time.sleep(0.5)
def until(check, seconds, every=1.0):
    end = time.time() + seconds
    while time.time() < end:
        value = check()
        if value: return value
        time.sleep(every)
    return None
def timeline(vm, test, user='Player'):
    w = windows(vm, user); note(test, 'windows seen\n    ' + '\n    '.join(f'{t - w[0][0]:7.1f}s {x}' for t, x in w[-25:]) if w else 'no windows seen'); return w

def page(seconds=60):
    """Looks inside a running app that was started with a debug port."""
    def find():
        try:
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=5))
            return next((t for t in tabs if t['type'] == 'page' and 'index.html' in t['url']), None)
        except Exception: return None
    tab = until(find, seconds, 2); assert tab, 'the app shows no page'
    ws = websocket.create_connection(tab['webSocketDebuggerUrl'].replace('127.0.0.1/', '127.0.0.1:9333/'), timeout=60, suppress_origin=True)
    def js(code):
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True, 'userGesture': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                if 'exceptionDetails' in m['result']: raise RuntimeError(json.dumps(m['result']['exceptionDetails'])[:500])
                return m['result']['result'].get('value')
    return js
DEBUG = '--remote-debugging-port=9222 --remote-allow-origins=*'
def close_app(vm):
    vm.ps("Get-Process HypeDrop, Bragbolt -ea 0 | Stop-Process -Force; Start-Sleep 2")
READ = """(async()=>({version: await electronAPI.getAppVersion(), hotkeys: await electronAPI.getHotkeys(), folder: await electronAPI.getClipsLocation(),
 clips: (await electronAPI.listLibrary()).clips.map(c=>({title:c.title,filePath:c.filePath,favorite:c.favorite})),
 quality: localStorage.getItem('hd_recording_quality'), audio: localStorage.getItem('hd_audio_settings'), countdown: localStorage.getItem('hd_countdown'), name: localStorage.getItem('discordHandle'),
 clipOpens: await (async()=>{ const c=(await electronAPI.listLibrary()).clips[0]; if(!c) return 'no clip'; const p=c.filePath.replaceAll('\\\\','/'); for (const scheme of ['hype-media','bragbolt-media']) { const r=await new Promise(done=>{ const v=document.createElement('video'); v.muted=true; v.onloadeddata=()=>done(scheme+' '+v.videoWidth+'x'+v.videoHeight+' '+v.duration.toFixed(1)+'s'); v.onerror=()=>done(null); setTimeout(()=>done(null),8000); v.src='file:///'+p; }); if(r) return r.replace(scheme,'plays'); } return 'does not play'; })() }))()"""

def prepare(disk, base, exe, installer, folder, cache):
    overlay(disk, base); offer(None); vm = boot(disk)
    shutil.copy(installer, FEED / 'old.exe'); shutil.copy('vm/watch.ps1', FEED / 'watch.ps1'); shutil.copy('clip.mp4', FEED / 'clip.mp4')
    log('installing', installer)
    vm.ps(f"iwr {HOST}/old.exe -OutFile C:\\old.exe -UseBasicParsing; Start-Process C:\\old.exe -ArgumentList '/S','/allusers' -Wait", timeout=400)
    vm.ps(f"""Set-Content 'C:\\Program Files\\{folder}\\resources\\app-update.yml' "provider: generic`nurl: {HOST}`nupdaterCacheDirName: {cache}" -Encoding Ascii
$k='HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon'; sp $k AutoAdminLogon '1'; sp $k DefaultUserName 'Player'; sp $k DefaultPassword '{PASSWORD}'; sp $k DefaultDomainName 'UACTEST'; rp $k AutoLogonCount -ea 0
netsh interface portproxy add v4tov4 listenport=9333 listenaddress=0.0.0.0 connectport=9222 connectaddress=127.0.0.1 | Out-Null
New-NetFirewallRule -DisplayName dbg -Direction Inbound -Protocol TCP -LocalPort 9333 -Action Allow -Profile Any | Out-Null""")
    vm.shutdown(); vm = boot(disk)
    assert until(lambda: 'Player' in vm.ps("(Get-CimInstance Win32_Process -Filter \"Name='explorer.exe'\" | % { (Invoke-CimMethod -InputObject $_ -MethodName GetOwner).User }) -join ','"), 180, 3), 'Player did not sign in'
    time.sleep(25); vm.key('esc'); vm.photo(disk + '-player-desktop')
    run_as(vm, 'Player', exe, DEBUG); js = page(90); time.sleep(6); vm.photo(disk + '-first-start')
    log(js("""(async()=>{ localStorage.setItem('hypedrop_seen_welcome','true'); localStorage.setItem('bragbolt_seen_welcome','true'); localStorage.setItem('hd_guest','1');
 localStorage.setItem('hd_recording_quality', JSON.stringify({...JSON.parse(localStorage.getItem('hd_recording_quality')||'{}'), fps:30, testMark:'quality'}));
 localStorage.setItem('hd_audio_settings', JSON.stringify({...JSON.parse(localStorage.getItem('hd_audio_settings')||'{}'), pushToTalk:true, testMark:'microphone'}));
 localStorage.setItem('hd_countdown','false'); localStorage.setItem('discordHandle','vm-test-player');
 const r = await electronAPI.setHotkey('record','Control+Shift+F7'); return JSON.stringify(r); })()"""))
    time.sleep(25); close_app(vm)
    (FEED / 'library.json').write_text(json.dumps([{'id': '1', 'title': 'My recognizable clip', 'filePath': 'C:\\Users\\Player\\Videos\\My test clips\\mine.mp4', 'durationSec': 5, 'createdAt': '2027-01-01T00:00:00.000Z', 'favorite': True}]))
    data = {'Bragbolt': 'bragbolt', 'HypeDrop': 'hypedrop-desktop'}[folder]; name = {'Bragbolt': 'bragbolt', 'HypeDrop': 'hypedrop'}[folder]
    vm.ps(f"""$d='C:\\Users\\Player\\AppData\\Roaming\\{data}'; $f='C:\\Users\\Player\\Videos\\My test clips'; mkdir $f -Force | Out-Null; iwr {HOST}/clip.mp4 -OutFile "$f\\mine.mp4" -UseBasicParsing
$s = gc "$d\\{name}-settings.json" -Raw | ConvertFrom-Json; $s | Add-Member clipsLocation $f -Force; [IO.File]::WriteAllText("$d\\{name}-settings.json", ($s | ConvertTo-Json -Depth 9))
iwr {HOST}/library.json -OutFile "$f\\library.json" -UseBasicParsing
icacls $f /grant 'Player:(OI)(CI)F' /T | Out-Null; gc "$d\\{name}-settings.json" """)
    run_as(vm, 'Player', exe, DEBUG); js = page(90); time.sleep(5); before = js(READ); note(disk, 'before the update ' + json.dumps(before)); vm.photo(disk + '-prepared')
    close_app(vm); vm.ps('Unregister-ScheduledTask start-Player -Confirm:$false'); vm.shutdown(); return before
def pixels(vm, name='look'):
    from PIL import Image
    vm.photo(name, show=False); return Image.open(RESULTS / f'{name}.png').convert('RGB')
def prompt_in_front(vm):
    """Windows darkens everything, also the taskbar, while the permission prompt is in front."""
    im = pixels(vm); w, h = im.size; strip = im.crop((0, h - 20, w, h - 4)).resize((1, 1)).getpixel((0, 0)); return sum(strip) / 3 < 150
def open_icon(vm, exe):
    """Picks the icon on the desktop by its name and opens it, like a player. Its place is not always the same."""
    vm.click(700, 300); time.sleep(0.5); vm.type('hypedrop' if 'HypeDrop' in exe else 'bragbolt'); time.sleep(0.5); vm.key('ret')
def start_update(vm, test, exe, version):
    offer(version); watch(vm); vm.key('meta_l', 'd'); time.sleep(2); open_icon(vm, exe); time.sleep(4)
    if not processes(vm): note(test, 'the icon did not start the app, trying once more'); vm.photo(f'{test}-icon'); time.sleep(1.5); open_icon(vm, exe)
    ok = prompt(vm); front = ok and prompt_in_front(vm); vm.photo(f'{test}-prompt'); note(test, f'permission prompt shown: {ok}, in front: {front}')
    if ok and not front:
        im = pixels(vm); w, h = im.size
        xs = [x for x in range(400, w - 300) for y in range(h - 36, h - 8, 2) if im.getpixel((x, y))[0] > 230 and 150 < im.getpixel((x, y))[1] < 215 and im.getpixel((x, y))[2] < 60]
        if xs: vm.click(max(xs) - 3, h - 22); time.sleep(3)
        note(test, f'clicked the blinking shield in the taskbar, in front now: {prompt_in_front(vm)}'); vm.photo(f'{test}-prompt-opened')
    return ok
def recovered(vm, since, seconds=120):
    """Seconds until the app's main window is visible again after `since`."""
    def check():
        w = windows(vm); now = [t for t, x in w if t > since and big(x)]
        if now: return now[0] - since
        if w and big(w[-1][1]): return 0.001
    return until(check, seconds)
