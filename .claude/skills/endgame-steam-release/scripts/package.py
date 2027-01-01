"""Small Steam update zips for The Endgame, made by comparing a CI build with what is live.

  python package.py --ci DIR --live DIR [--live DIR ...] [--mac-zip FILE]

--ci    the downloaded CI run: endgame-<os>/endgame-<os>.zip and endgame-dlc3d/endgame-dlc3d.zip
--live  folders that add up to the live build, oldest first: full endgame-<os>.zip files, then endgame-<os>-merge.zip
        files laid over them. A later full zip replaces everything before it.
--mac-zip  the signed Mac update zip from sign-mac.sh; run this script once without it, then again with it.

Writes <ci>/merge/endgame-<name>-merge.zip, <ci>/merge/mac-sign/ (what sign-mac.sh needs) and <ci>/fingerprints.json,
which verify.js is compared with once Steam has built the depots.
"""
import argparse, hashlib, json, pathlib, shutil, stat, sys, zipfile

APP = 'TheEndgameIsMe.app/Contents/'
DEPOT = {'windows': '5629951', 'mac': '5629952', 'linux': '5629953', 'dlc3d': '5866470'}
MAC_FILES = [APP + n for n in ('_CodeSignature/CodeResources', 'MacOS/TheEndgameIsMe', 'Resources/app.asar', 'Info.plist')]

ap = argparse.ArgumentParser()
ap.add_argument('--ci', required=True, type=pathlib.Path)
ap.add_argument('--live', required=True, action='append', type=pathlib.Path)
ap.add_argument('--mac-zip', type=pathlib.Path)
a = ap.parse_args()
out = a.ci / 'merge'
out.mkdir(exist_ok=True)


def is_link(i):
    return stat.S_ISLNK(i.external_attr >> 16)


def read(path):
    """{name: sha1} of a zip's files. Folders are left out, and so are links: Steam lists no checksum for either."""
    with zipfile.ZipFile(path) as z:
        return {i.filename: hashlib.sha1(z.read(i)).hexdigest() for i in z.infolist() if not i.is_dir() and not is_link(i)}


def live_zips(name):
    zips = []
    for d in a.live:
        full, merge = sorted(d.rglob(f'endgame-{name}.zip')), sorted(d.rglob(f'endgame-{name}-merge.zip'))
        if len(full) > 1 or len(merge) > 1:
            sys.exit(f'{d}: more than one {name} package, point --live at a single release')
        if full:
            zips = full[:]
        zips += merge if not full else []
    if not zips:
        sys.exit(f'no live package for {name} in {[str(d) for d in a.live]}')
    return zips


def fingerprint(files):
    return hashlib.sha256('\n'.join(sorted(set(files.values()))).encode()).hexdigest()[:12]


def write(path, source, names):
    with zipfile.ZipFile(source) as z, zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as q:
        for n in names:
            q.writestr(n, z.read(n))


prints = {}
for name, depot in DEPOT.items():
    new_zip = a.ci / f'endgame-{name}' / f'endgame-{name}.zip'
    new, base = read(new_zip), {}
    bases = live_zips(name)
    for z in bases:
        base.update(read(z))
    changed = [n for n in new if base.get(n) != new[n]]
    gone = [n for n in base if n not in new]
    # a merge can add and replace files but never delete one, and a new Electron needs the whole package
    if gone:
        sys.exit(f'{name}: the live build has files this one dropped, so send the full zip as Standard: {gone[:8]}')
    if name != 'dlc3d':
        added = [n for n in changed if n not in base]
        if added:
            sys.exit(f'{name}: new files outside the game archive (a new Electron?), send the full zip: {added[:8]}')
    if name == 'linux' and changed not in ([], ['resources/app.asar']):   # nothing signs Linux, so this check is exact
        sys.exit(f'linux: more than app.asar changed (a new Electron?), send the full zips: {changed[:8]}')

    if name == 'mac':
        d = out / 'mac-sign'
        shutil.rmtree(d, ignore_errors=True)
        d.mkdir()
        with zipfile.ZipFile(new_zip) as z:
            (d / 'app.asar').write_bytes(z.read(APP + 'Resources/app.asar'))
            (d / 'Info.plist').write_bytes(z.read(APP + 'Info.plist'))
        for i, z in enumerate(bases):
            shutil.copy(z, d / f'base-{i}.zip')
        if not a.mac_zip:
            print('mac      now run sign-mac.sh on', d)
            continue
        signed = read(a.mac_zip)
        if sorted(signed) != sorted(MAC_FILES):
            sys.exit(f'mac: the signed zip should hold exactly {MAC_FILES}')
        if signed[APP + 'Resources/app.asar'] != new[APP + 'Resources/app.asar']:
            sys.exit('mac: the signed zip holds a different app.asar from this CI build')
        target = out / 'endgame-mac-merge.zip'
        if a.mac_zip.resolve() != target.resolve():
            shutil.copy(a.mac_zip, target)
    else:
        target = out / f'endgame-{name}-merge.zip'
        write(target, new_zip, changed if name == 'dlc3d' else ['resources/app.asar'])
    base.update(read(target))
    prints[depot] = {'files': len(base), 'unique': len(set(base.values())), 'fingerprint': fingerprint(base)}
    print(f'{name:8} {target.stat().st_size / 1e6:6.1f} MB', depot, prints[depot])

(a.ci / 'fingerprints.json').write_text(json.dumps(prints, indent=2))
