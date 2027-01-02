"""Starts the Windows VM and talks to it: keyboard, mouse and pictures like a person at the screen, and PowerShell as Admin."""
import base64, json, os, pathlib, socket, subprocess, time
import winrm
RESULTS = pathlib.Path('results'); RESULTS.mkdir(exist_ok=True)
PASSWORD = 'Test-1234'
SIZE = ('4', '8G')
t0 = time.time()
def log(*a): print(f'[{time.time()-t0:7.1f}]', *a, flush=True)

class VM:
    def __init__(self, disk, cds=(), network='user,id=n,hostfwd=tcp:127.0.0.1:5985-:5985'):
        for f in ('qmp.sock',): pathlib.Path(f).unlink(missing_ok=True)
        vars_ = disk + '.vars'
        if not os.path.exists(vars_): subprocess.check_call(['cp', '/usr/share/OVMF/OVMF_VARS_4M.fd', vars_])
        cmd = ['qemu-system-x86_64', '-enable-kvm', '-machine', 'q35', '-cpu', 'host,hv_relaxed,hv_vapic,hv_spinlocks=0x1fff,hv_time',
               '-smp', SIZE[0], '-m', SIZE[1], '-rtc', 'base=utc',
               '-drive', 'if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd', '-drive', f'if=pflash,format=raw,file={vars_}',
               '-drive', f'file={disk},if=none,id=d0,cache=unsafe,discard=unmap', '-device', 'ide-hd,drive=d0,bus=ide.0,bootindex=1',
               '-netdev', network, '-device', 'e1000e,netdev=n', '-device', 'qemu-xhci', '-device', 'usb-tablet', '-device', 'usb-kbd',
               '-vga', 'std', '-display', 'none', '-qmp', 'unix:qmp.sock,server=on,wait=off']
        for i, cd in enumerate(cds): cmd += ['-drive', f'file={cd},if=none,id=c{i},media=cdrom,readonly=on', '-device', f'ide-cd,drive=c{i},bus=ide.{i+1},bootindex={i+2}']
        self.process = subprocess.Popen(cmd)
        for _ in range(100):
            try:
                self.sock = socket.socket(socket.AF_UNIX); self.sock.connect('qmp.sock'); break
            except OSError: time.sleep(0.1)
        self.file = self.sock.makefile('rw'); self.file.readline(); self.qmp('qmp_capabilities')
    def qmp(self, command, **args):
        self.file.write(json.dumps({'execute': command, 'arguments': args}) + '\n'); self.file.flush()
        while True:
            answer = json.loads(self.file.readline())
            if 'error' in answer: raise RuntimeError(answer['error'])
            if 'return' in answer: return answer['return']
    def key(self, *keys, pause=0.08):
        self.qmp('send-key', keys=[{'type': 'qcode', 'data': k} for k in keys]); time.sleep(pause + 0.1)
    def type(self, text):
        special = {'-': ('minus',), ' ': ('spc',), '.': ('dot',), '\\': ('backslash',), '/': ('slash',), ':': ('shift', 'semicolon')}
        for c in text:
            if c in special: self.key(*special[c])
            elif c.isupper(): self.key('shift', c.lower())
            else: self.key(c)
    def click(self, x, y, width=1280, height=800):
        x = max(0, min(x, width - 1))
        move = lambda axis, v, size: {'type': 'abs', 'data': {'axis': axis, 'value': int(v * 32767 / size)}}
        self.qmp('input-send-event', events=[move('x', x, width), move('y', y, height)]); time.sleep(0.15)
        for down in (True, False): self.qmp('input-send-event', events=[{'type': 'btn', 'data': {'button': 'left', 'down': down}}]); time.sleep(0.08)
    def photo(self, name, show=True):
        """Keeps a picture, and prints a small copy into the log."""
        png = RESULTS / f'{name}.png'
        self.qmp('screendump', filename=str(png.resolve()), format='png'); time.sleep(0.3)
        if show:
            small = subprocess.run(['convert', str(png), '-resize', '960x', '-quality', '45', 'jpg:-'], capture_output=True).stdout
            print(f'PHOTO {name} ' + base64.b64encode(small).decode(), flush=True)
        log('photo', name)
    def ps(self, script, timeout=120, quiet=False):
        session = winrm.Session('http://127.0.0.1:5985/wsman', auth=('Admin', PASSWORD), transport='ntlm', operation_timeout_sec=timeout, read_timeout_sec=timeout + 20)
        # Right after a start Windows sometimes refuses to open the remote shell. The script has not run then.
        for left in range(8, -1, -1):
            try: shell = session.protocol.open_shell(); break
            except winrm.exceptions.WSManFaultError:
                if not left: raise
                time.sleep(2)
        import types
        session.protocol.open_shell = lambda *a, **k: shell
        answer = session.run_ps('$ProgressPreference="SilentlyContinue"\n' + script)
        out = answer.std_out.decode(errors='replace').strip()
        if answer.status_code and not quiet: log('PowerShell problem:', answer.std_err.decode(errors='replace')[:800])
        return out
    def wait_ps(self, minutes=10):
        for end in iter(lambda: time.time(), None):
            if self.process.poll() is not None: raise RuntimeError(f'the VM stopped with {self.process.returncode}')
            try:
                if self.ps('Test-Path C:\\ready.txt', timeout=10) == 'True': return
            except Exception: pass
            if time.time() - self.started > minutes * 60: raise TimeoutError('Windows did not answer')
            time.sleep(3)
    started = property(lambda self: self.__dict__.setdefault('_s', time.time()))
    def shutdown(self):
        try: self.ps('shutdown /s /t 0 /f', timeout=20)
        except Exception as e: log('shutdown:', e)
        try: self.process.wait(150)
        except subprocess.TimeoutExpired: self.process.kill(); raise
    def kill(self): self.process.kill(); self.process.wait()
