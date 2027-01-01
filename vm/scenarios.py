import json, pathlib, subprocess, time, traceback, sys
import tests as T
from tests import *
def attempt(name, work):
    try: work()
    except Exception as e: note(name, 'SCRIPT PROBLEM ' + repr(e)); traceback.print_exc()
def main():
    subprocess.check_call('ffmpeg -loglevel error -y -f lavfi -i testsrc=size=640x360:rate=30 -f lavfi -i sine=440 -t 5 -c:v libx264 -pix_fmt yuv420p -c:a aac clip.mp4', shell=True)
    subprocess.check_call('curl -fsSL -o hd183.exe https://github.com/Hypedot/hypedrop-desktop/releases/download/v1.8.3/HypeDrop-Setup.exe', shell=True)
    assert sha512('hd183.exe') == SHA_183
    prepare('roundA.qcow2', 'base.qcow2', OLD, 'hd183.exe', 'HypeDrop', 'hypedrop-desktop-updater')
    def explore():
        overlay('x.qcow2', 'roundA.qcow2'); vm = boot('x.qcow2'); time.sleep(20)
        start_update(vm, 'T1', OLD, '1.8.4')
        t = guest_time(vm); vm.key('esc'); r = recovered(vm, t); note('T1', f'app back after {r} s'); time.sleep(3); vm.photo('T1-after-no'); state(vm, 'T1'); timeline(vm, 'T1')
        close_app(vm); start_update(vm, 'X', OLD, '1.8.4')
        for i in range(6): vm.key('tab'); vm.photo(f'X-tab{i+1}')
        vm.kill()
    attempt('T1', explore)
if __name__ == '__main__': main()
