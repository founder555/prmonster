#!/bin/sh
# Headless Blender for the (aarch64) sandbox. The official blender.org tarballs are
# x86_64-only on Linux, so we use Debian trixie's Blender 4.3.2 (Cycles CPU, no OIDN).
# The sandbox root resets often, so the packages are unpacked into a persistent dir
# instead of installed:  install.sh DIR   ->  DIR/blender.sh is a drop-in `blender`.
set -e
R=${1:-$PWD/blender-root}
mkdir -p "$R/debs" "$R/root"
if [ ! -x "$R/root/usr/bin/blender" ]; then
  sudo apt-get update -qq || true
  cd "$R/debs"
  apt-get download $(apt-get install -s --no-install-recommends blender python3-numpy | awk '/^Inst/{print $2}')
  for d in *.deb; do dpkg -x "$d" "$R/root"; done
fi
cat > "$R/blender.sh" <<EOS
#!/bin/sh
R=$R
export LD_LIBRARY_PATH=\$R/root/usr/lib/aarch64-linux-gnu:\$R/root/usr/lib/aarch64-linux-gnu/blas:\$R/root/usr/lib/aarch64-linux-gnu/lapack:\$R/root/usr/lib:\$LD_LIBRARY_PATH
export BLENDER_SYSTEM_RESOURCES=\$R/root/usr/share/blender
export PYTHONPATH=\$R/root/usr/lib/python3/dist-packages
exec \$R/root/usr/bin/blender --python-use-system-env "\$@"
EOS
chmod +x "$R/blender.sh"
"$R/blender.sh" -b --version | head -1
