import re, subprocess, time, urllib.request
from vmlib import VM, log
page = 'https://www.microsoft.com/en-us/evalcenter/download-windows-11-enterprise'
html = urllib.request.urlopen(urllib.request.Request(page, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'})).read().decode(errors='replace').replace('&amp;', '&')
links = list(dict.fromkeys(re.findall(r'https://go\.microsoft\.com/fwlink/[^"\' <]+', html)))
log(len(links), 'download links')
iso = None
for link in [l for l in links if re.search(r'culture=en-us|0x409', l, re.I)][:12]:
    final = subprocess.run(['curl', '-sIL', '-o', '/dev/null', '-w', '%{url_effective}', link], capture_output=True, text=True).stdout
    log(link, '->', final)
    if re.search(r'CLIENTENTERPRISEEVAL.*x64.*\.iso', final, re.I): iso = final; break
assert iso, 'no ISO found'
subprocess.check_call(['curl', '-fL', '--retry', '3', '-sS', '-o', 'win.iso', iso])
log('ISO ready'); subprocess.call(['ls', '-l', 'win.iso'])
subprocess.check_call('mkdir -p u && cp vm/autounattend.xml vm/first.ps1 u/ && genisoimage -quiet -J -r -V UNATTEND -o unattend.iso u && qemu-img create -q -f qcow2 disk.qcow2 64G', shell=True)
vm = VM('disk.qcow2', ['win.iso', 'unattend.iso'], network='user,id=n,restrict=on,hostfwd=tcp:127.0.0.1:5985-:5985')
# "Press any key to boot from CD"
for _ in range(25): vm.key('ret'); time.sleep(0.6)
vm.photo('install-00')
start = time.time(); n = 0
while True:
    time.sleep(20); n += 1
    if vm.process.poll() is not None: raise SystemExit('the VM stopped')
    if n % 12 == 0: vm.photo(f'install-{n*20//60:02d}min')
    if n > 20:
        try:
            if vm.ps('Test-Path C:\\ready.txt', timeout=10, quiet=True) == 'True': break
        except Exception: pass
    if time.time() - start > 75 * 60: vm.photo('install-stuck'); raise SystemExit('Windows was not installed in time')
log('Windows is ready')
log(vm.ps("Get-Content C:\\first.log; $v=gp 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'; \"$($v.ProductName) $($v.DisplayVersion) build $($v.CurrentBuild).$($v.UBR)\"; gp HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System | select EnableLUA,ConsentPromptBehaviorUser,PromptOnSecureDesktop | fl; Get-LocalGroupMember Administrators | % Name"))
vm.photo('install-done')
vm.ps('Optimize-Volume -DriveLetter C -ReTrim; compact /compactos:always | Out-Null', timeout=600)
vm.shutdown()
subprocess.check_call('rm -f win.iso && qemu-img convert -O qcow2 -c -o compression_type=zstd disk.qcow2 base.qcow2 && rm disk.qcow2 && ls -l base.qcow2', shell=True)
