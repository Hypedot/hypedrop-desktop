import json, subprocess, sys, time, traceback
from tests import *
before = {}
def attempt(name, disk, work):
    vm = None
    try:
        overlay('x.qcow2', disk); vm = boot('x.qcow2')
        until(lambda: 'explorer' in vm.ps("Get-Process explorer -ea 0 | % ProcessName"), 90, 3); time.sleep(20); vm.key('esc')
        work(vm)
    except Exception as e:
        note(name, 'SCRIPT PROBLEM ' + repr(e)[:600]); traceback.print_exc()
        try: vm.photo(name + '-problem'); state(vm, name); timeline(vm, name)
        except Exception: pass
    finally:
        if vm and vm.process.poll() is None: vm.kill()
def say_no(vm, t, label):
    t0 = guest_time(vm); vm.key('esc'); closed = until(lambda: vm.ps('(Get-Process consent -ea 0 | measure).Count') == '0', 12); note(t, f'prompt closed by No: {bool(closed)}'); r = recovered(vm, t0); note(t, f'{label}: app visible again after {r if r is None else round(r, 1)} s'); time.sleep(4); vm.photo(f'{t}-after-no')
def data_kept(vm, t, disk, exe):
    close_app(vm); offer(None); run_as(vm, 'Player', exe, DEBUG); js = page(120); time.sleep(6); now = js(READ); note(t, 'data now ' + json.dumps(now))
    was = before[disk]; keys = ['hotkeys', 'folder', 'quality', 'audio', 'countdown', 'name', 'clips', 'clipOpens']
    note(t, 'data kept: ' + ', '.join(f"{k} {'same' if now.get(k) == was.get(k) else 'DIFFERENT'}" for k in keys)); vm.photo(f'{t}-data')
def approve(vm, t, exe=NEW):
    vm.type(PASSWORD); vm.photo(f'{t}-password'); t0 = guest_time(vm); vm.key('ret')
    r = until(lambda: next((tt - t0 for tt, x in windows(vm) if tt > t0 and 'Bragbolt ' in x and big(x)), None), 240)
    note(t, f'Bragbolt open {r if r is None else round(r, 1)} s after the password'); time.sleep(8); vm.photo(f'{t}-updated'); p = state(vm, t); timeline(vm, t); return p
def switch_to(vm, user, t):
    vm.ps(r"sp HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System dontdisplaylastusername 1 -Type DWord; $s=(Get-Process explorer -ea 0 | sort StartTime | select -Last 1).SessionId; tsdiscon $s")
    time.sleep(8); vm.photo(f'{t}-sign-in-{user}'); vm.type(user); vm.key('tab'); vm.type(PASSWORD); vm.key('ret')
    ok = until(lambda: user in vm.ps("(Get-CimInstance Win32_Process -Filter \"Name='explorer.exe'\" | % { (Invoke-CimMethod -InputObject $_ -MethodName GetOwner).User }) -join ','").split(','), 180, 3)
    time.sleep(25); vm.key('esc'); vm.photo(f'{t}-desktop-{user}'); note(t, f'{user} signed in: {bool(ok)}')

def round_tests(letter, disk, exe, version):
    L = letter
    def t1(vm):
        start_update(vm, f'T1{L}', exe, version); say_no(vm, f'T1{L}', 'No'); state(vm, f'T1{L}'); timeline(vm, f'T1{L}')
        data_kept(vm, f'T1{L}', disk, exe); close_app(vm)
        note(f'T1{L}', 'update offered again at the next start:'); start_update(vm, f'T1{L}-again', exe, version)
    def t2(vm): start_update(vm, f'T2{L}', exe, version); approve(vm, f'T2{L}'); time.sleep(75); note('T2', 'old download folder after a minute: ' + vm.ps('Test-Path C:\\Users\\Player\\AppData\\Local\\hypedrop-desktop-updater')); data_kept(vm, f'T2{L}', disk, NEW)
    def t3(vm): start_update(vm, 'T3', exe, version); time.sleep(72); vm.photo('T3-still-waiting'); note('T3', 'waited 72 s more'); approve(vm, 'T3'); data_kept(vm, 'T3', disk, NEW)
    def t5(vm):
        start_update(vm, f'T5{L}', exe, version); run_as(vm, 'Player', exe, name='second'); time.sleep(12)
        note(f'T5{L}', 'running after the second start: ' + str(processes(vm))); vm.photo(f'T5{L}-second'); say_no(vm, f'T5{L}', 'No'); time.sleep(8); state(vm, f'T5{L}'); timeline(vm, f'T5{L}')
    def t7(vm):
        t = f'T7{L}'; offer(None); switch_to(vm, 'Player2', t); run_as(vm, 'Player2', exe, '--disable-3d-apis', name='other'); time.sleep(25); vm.photo(f'{t}-other-app'); note(t, 'other user: ' + str(processes(vm)))
        # The VM has no graphics card, so drawing the app takes most of its processors. Let Windows put it last.
        note(t, 'processor use of the other app: ' + vm.ps("$a=(Get-Process Bragbolt,HypeDrop -ea 0 | measure CPU -Sum).Sum; Start-Sleep 5; $b=(Get-Process Bragbolt,HypeDrop -ea 0 | measure CPU -Sum).Sum; \"$([math]::Round(($b-$a)/5,2)) of 4 cores\"; Get-Process Bragbolt,HypeDrop -ea 0 | % { $_.PriorityClass='Idle' }"))
        switch_to(vm, 'Player', t); start_update(vm, t, exe, version); vm.type(PASSWORD); vm.key('ret')
        t0 = guest_time(vm); shown = until(lambda: next((tt - t0 for tt, x in windows(vm) if tt > t0 - 3 and "'Bragbolt Setup'" in x), None), 90)
        time.sleep(2); vm.photo(f'{t}-message'); note(t, f'message after {shown if shown is None else round(shown, 1)} s'); state(vm, t)
        vm.click(792, 475); time.sleep(40); vm.photo(f'{t}-end'); state(vm, t)
        if prompt(vm, 2): note(t, 'the reopened app asks again'); say_no(vm, t, 'then No'); state(vm, t)
        timeline(vm, t)
        offer(None); run_as(vm, 'Player', NEW if 'Bragbolt.exe' in vm.ps("gci 'C:\\Program Files\\Bragbolt' -Name -ea 0") else OLD, name='by-hand'); time.sleep(20); vm.photo(f'{t}-opened-by-hand'); note(t, 'after opening by hand: ' + str(processes(vm)))
    def t4(vm):
        t = f'T4{L}'; start_update(vm, t, exe, version); vm.type('wrong-1'); vm.key('ret'); time.sleep(4); vm.photo(f'{t}-wrong-password'); note(t, 'prompt still open after a wrong password: ' + str(prompt(vm, 4)))
        say_no(vm, t, 'then No'); state(vm, t); close_app(vm)
        # By default Windows only offers the administrator here. This Windows policy lets the player type any account.
        vm.ps(r"New-Item HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\CredUI -Force | Out-Null; sp HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\CredUI EnumerateAdministrators 0 -Type DWord")
        t += '-account'; start_update(vm, t, exe, version)
        for i in range(1, 6):
            if not prompt(vm, 8): break
            vm.type('Player2'); vm.key('tab'); vm.type(PASSWORD); vm.photo(f'{t}-{i}-typed'); vm.key('ret'); time.sleep(5); vm.photo(f'{t}-{i}-answer'); note(t, f'try {i}: prompt open {prompt(vm, 1)}, ' + vm.ps("(Get-Process consent, *-Setup* -ea 0 | % { \"$($_.ProcessName) $($_.Id)\" }) -join ', '"))
            if i == 3: break
        say_no(vm, t, 'then No'); time.sleep(5); state(vm, t); timeline(vm, t)
    names = {'t4': t4, 't1': t1, 't2': t2, 't3': t3, 't5': t5, 't7': t7}
    for name in RUN[L]: attempt(name.upper() + L, disk, names[name])

RUN = {'A': [], 'B': []}
def main():
    subprocess.check_call('ffmpeg -loglevel error -y -f lavfi -i testsrc=size=640x360:rate=30 -f lavfi -i sine=440 -t 5 -c:v libx264 -pix_fmt yuv420p -c:a aac clip.mp4', shell=True)
    subprocess.check_call('curl -fsSL -o hd183.exe https://github.com/Hypedot/hypedrop-desktop/releases/download/v1.8.3/HypeDrop-Setup.exe', shell=True)
    assert sha512('hd183.exe') == SHA_183
    RUN[sys.argv[1][0]] = ['t' + sys.argv[1][1:]]
    log(open('installers/SHA256.txt').read())
    if RUN['A']: before['roundA.qcow2'] = prepare('roundA.qcow2', 'base.qcow2', OLD, 'hd183.exe', 'HypeDrop', 'hypedrop-desktop-updater'); round_tests('A', 'roundA.qcow2', OLD, '1.8.4')
    if RUN['B']: before['roundB.qcow2'] = prepare('roundB.qcow2', 'base.qcow2', NEW, 'installers/Bragbolt-1.8.4-test.exe', 'Bragbolt', 'bragbolt-updater'); round_tests('B', 'roundB.qcow2', NEW, '1.8.5')
if __name__ == '__main__': main()
