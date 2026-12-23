"""Manage the per-user Wayfare phone helper. No system-wide changes."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys

os.umask(0o077)
home = Path.home()
root = home / "Library/Application Support/Wayfare Mobile"
label = "app.wayfare.private.home"
domain = "gui/" + str(os.getuid())
agent = home / "Library/LaunchAgents" / (label + ".plist")

def ctl(*args, check=True):
    return subprocess.run(["/bin/launchctl", *args], check=check, capture_output=not check)

def restart():
    if ctl("print",domain + "/" + label,check=False).returncode==0:
        ctl("bootout",domain + "/" + label)
    ctl("bootstrap",domain,str(agent))

if __name__=="__main__":
    verb=sys.argv[1] if len(sys.argv)>1 else "install"
    if verb=="uninstall":
        ctl("bootout",domain + "/" + label,check=False)
        agent.unlink(missing_ok=True)
        print("Stopped Wayfare Home and removed its login entry. Local trips and certificates are unchanged.")
    elif verb=="install":
        for name in ["server.mjs","validate.mjs","exchange","site/index.html","server.key","server.pem","settings.json"]:
            assert (root / name).is_file(),name
        node=shutil.which("node")
        if not node:
            raise RuntimeError("Node.js required")
        agent.parent.mkdir(parents=True,exist_ok=True)
        desc=dict(Label=label,ProgramArguments=[node,str(root/"server.mjs")],
                  WorkingDirectory=str(root),RunAtLoad=True,KeepAlive=True,
                  ProcessType="Background",ThrottleInterval=15,Umask=0o077,
                  StandardErrorPath=str(root/"helper-errors.log"))
        agent.write_bytes(plistlib.dumps(desc))
        restart()
        print("Wayfare Home is configured for this Mac login.")
    elif verb=="restart":
        restart()
    else:
        raise SystemExit("Use install, restart or uninstall.")
