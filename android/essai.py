"""Essai de l'APK dans l'émulateur : lancement, compteur, persistance, import, export."""
import json, re, subprocess, time
def adb(*a): return subprocess.run(['adb', *a], capture_output=True, timeout=90).stdout
log = open('sortie/essai.txt', 'w')
def say(*a): print(*a, flush=True); print(*a, file=log, flush=True)
def dump():
    adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); return adb('shell', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
def find(t, tries=8):
    for _ in range(tries):
        for n in re.findall(r'<node [^>]*>', dump()):
            if any(re.search(t, v) for v in re.findall(r'(?:text|content-desc)="([^"]*)"', n)):
                x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())
                if x2 > x1 and y2 > y1: return (x1 + x2) // 2, (y1 + y2) // 2
        time.sleep(2)
def tap(t):
    p = find(t); say('touche', t, p)
    if p: adb('shell', 'input', 'tap', *map(str, p)); time.sleep(1.5)
    return p
def shot(n): open(f'sortie/{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p'))
def start(): adb('shell', 'am', 'start', '-W', '-n', 'com.mrlight.itqan/.MainActivity'); time.sleep(8)
json.dump({'v': 1, 'app': 'mushaf-itqan', 'rec': {str(p): {'2026-12-25': p % 9} for p in range(1, 60)}, 'marks': [539]}, open('/tmp/itqan-test.json', 'w'))
say(adb('install', '/tmp/essai.apk').decode())
adb('push', '/tmp/itqan-test.json', '/sdcard/Download/itqan-test.json')
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable')
# Coordonnées d'un Pixel 6 (1080 x 2400) : le contenu web n'est pas lisible par uiautomator.
def at(n, x, y, w=1.5): say('touche', n); adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(w)
def down():
    for _ in range(5): adb('shell', 'input', 'swipe', '400', '1900', '400', '700', '200'); time.sleep(.6)
start()
at('+', 708, 2232); at('+', 708, 2232); shot('1-deux-fautes')
adb('shell', 'am', 'force-stop', 'com.mrlight.itqan'); start(); shot('2-relance')
at('paramètres', 94, 214); down(); shot('3-parametres')
at('importer', 771, 2057, 4)
if not find('itqan-test', 2): tap('Show roots'); tap('^Downloads$')
tap('itqan-test'); shot('4-importe')
at('exporter', 309, 2057, 4); tap('(?i)^save$'); time.sleep(1); shot('5-exporte')
say('exports :', adb('shell', 'ls -la /sdcard/Download; cat /sdcard/Download/itqan-2*').decode()[:900])
adb('shell', 'input', 'keyevent', '4'); time.sleep(1)
at('paramètres', 94, 214); at('dashboard', 540, 392); shot('6-dashboard')
adb('shell', 'input', 'keyevent', '4'); time.sleep(1); shot('7-retour')
say('erreurs :', '\n'.join(l for l in adb('logcat', '-d').decode('utf8', 'ignore').splitlines() if 'AndroidRuntime' in l and 'mrlight' in l or 'chromium' in l and 'Uncaught' in l) or 'aucune')
