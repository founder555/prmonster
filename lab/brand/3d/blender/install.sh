#!/bin/sh
# Headless Blender for this sandbox. The official tarball is x86_64-only and the
# sandbox is aarch64, so we use Debian trixie's Blender 4.3.2 (Cycles CPU included).
set -e
sudo apt-get update -qq || true
command -v blender >/dev/null || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends blender python3-numpy
blender -b --version | head -1
