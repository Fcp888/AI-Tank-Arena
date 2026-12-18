"""Create a standalone x64 EXE and a per-user MSI. No admin rights required."""

import hashlib
import os
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

from icon import make_icon

root = Path(__file__).resolve().parents[1]
os.chdir(root)
out = root / "dist"
cache = root / ".cache"
out.mkdir(exist_ok=True)
cache.mkdir(exist_ok=True)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dependency(package, version, digest):
    pkg = package.lower()
    path = cache / (pkg + "-" + version + ".zip")
    if not path.exists() or sha(path) != digest:
        address = f"https://api.nuget.org/v3-flatcontainer/{pkg}/{version}/{pkg}.{version}.nupkg"
        for i in range(3):
            try:
                print("Fetching", package, version, flush=True)
                with urlopen(address, timeout=80) as response:
                    path.write_bytes(response.read())
                if sha(path) == digest:
                    break
            except OSError:
                if i == 2:
                    raise
        if sha(path) != digest:
            raise RuntimeError("Unexpected package hash: " + package)
    folder = cache / (pkg + "-" + version)
    with ZipFile(path) as bundle:
        bundle.extractall(folder)
    return folder


def run(*cmd):
    subprocess.run([str(v) for v in cmd], check=True)


run(sys.executable, "check/build.py")
wv = dependency(
    "Microsoft.Web.WebView2",
    "1.0.4402.50",
    "ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b",
)
make_icon(out / "arena.ico")
notices = out / "THIRD-PARTY-NOTICES.txt"
notices.write_text(
    "Microsoft.Web.WebView2 1.0.4402.50\n\n"
    + "\n\n".join((wv / f).read_text(encoding="utf-8-sig") for f in ("LICENSE.txt", "NOTICE.txt")),
    encoding="utf-8",
)
exe = out / "AI-Tank-Arena.exe"
compiler = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
args = [
    compiler,
    "/nologo",
    "/optimize+",
    "/target:winexe",
    "/platform:x64",
    "/codepage:65001",
    "/win32manifest:" + str(root / "desktop/app.manifest"),
    "/win32icon:" + str(out / "arena.ico"),
    "/out:" + str(exe),
    "/reference:System.Drawing.dll",
    "/reference:System.Windows.Forms.dll",
    "/reference:System.Web.Extensions.dll",
    "/resource:AI 坦克乱斗.html,Arena.html",
    "/resource:" + str(notices) + ",Notices.txt",
    "/resource:LICENSE,License.txt",
    "/resource:" + str(wv / "runtimes/win-x64/native/WebView2Loader.dll") + ",WebView2Loader.dll",
]
for suffix in ["Core", "WinForms"]:
    lib = "Microsoft.Web.WebView2." + suffix + ".dll"
    file = wv / "lib/net462" / lib
    args.extend(["/reference:" + str(file), "/resource:" + str(file) + "," + lib])
run(*args, root / "desktop/Program.cs", root / "desktop/Storage.cs")
print("EXE:", exe, exe.stat().st_size)
if "--exe-only" in sys.argv:
    sys.exit()
wix = dependency("wix", "4.0.6", "a94dd42ae1fb56b32da180e2173ceda4f0d10b4c8871c5ee59ecb502131a1eb6")
msi = out / "AI-Tank-Arena-Setup-x64.msi"
run(
    wix / "tools/net6.0/any/wix.exe",
    "build",
    "-arch",
    "x64",
    "-d",
    "Source=" + str(root),
    "-d",
    "Output=" + str(out),
    "-o",
    msi,
    "-intermediateFolder",
    cache / "wix-obj",
    "desktop/Installer.wxs",
)
web = out / "AI-Tank-Arena.html"
shutil.copyfile("AI 坦克乱斗.html", web)
bundle = out / "AI-Tank-Arena-Portable-x64.zip"
with ZipFile(bundle, "w", compression=ZIP_DEFLATED, compresslevel=9) as z:
    for file in (exe, notices, Path("LICENSE"), Path("先看这里.txt"), Path("参赛提示词.txt")):
        z.write(file, arcname=file.name)
with ZipFile(bundle) as z:
    assert z.testzip() is None and z.read(exe.name) == exe.read_bytes()
files = [exe, msi, bundle, web, notices]
(out / "SHA256SUMS.txt").write_text(
    "".join(sha(f) + "  " + f.name + "\n" for f in files), encoding="ascii"
)
for f in files:
    print(f.name, sha(f))
