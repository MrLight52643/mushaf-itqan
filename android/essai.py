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
start(); shot('1-lancement')
tap('Ajouter une faute, page 1$'); tap('Ajouter une faute, page 1$')
adb('shell', 'am', 'force-stop', 'com.mrlight.itqan'); start()
say('2 fautes après fermeture :', bool(find('2 fautes, page 1$'))); shot('2-relance')
tap('^Paramètres$')
for _ in range(4):
    if find('^Importer$', 1): break
    adb('shell', 'input', 'swipe', '540', '1700', '540', '700', '300'); time.sleep(1)
tap('^Importer$'); time.sleep(3); shot('3-selecteur')
if not find('itqan-test', 2):
    tap('Show roots|Afficher'); tap('^Downloads$')
tap('itqan-test'); time.sleep(2); shot('4-importe')
tap('^Exporter$'); time.sleep(3); tap('(?i)^save$'); time.sleep(2)
say('exports :', adb('shell', 'ls -la /sdcard/Download').decode())
adb('shell', 'input', 'keyevent', '4'); time.sleep(1)
tap('^Paramètres$'); tap('^Tableau de bord$'); time.sleep(1)
say('59 pages :', bool(find('59|pages évaluées sur 604', 2))); shot('5-dashboard')
say('erreurs :', '\n'.join(l for l in adb('logcat', '-d').decode('utf8', 'ignore').splitlines() if 'com.mrlight' in l and ('FATAL' in l or 'crash' in l) or 'chromium' in l and 'Uncaught' in l) or 'aucune')
