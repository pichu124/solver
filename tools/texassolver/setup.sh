#!/usr/bin/env bash
# Fetch TexasSolver (console branch, pinned), apply the flop-dump patch and build
# console_solver into tools/texassolver/src/build/. Needs git, cmake, a C++17 compiler.
set -euo pipefail
cd "$(dirname "$0")"
COMMIT=02c8021ee1307c18aa1e76b772c6ae1451601bc6
if [ ! -d src/.git ]; then
  git clone -q -b console https://github.com/bupticybee/TexasSolver.git src
fi
cd src
git checkout -q "$COMMIT"
git apply --check ../flopdump.patch 2>/dev/null && git apply ../flopdump.patch || echo "patch already applied"
mkdir -p build && cd build
cmake .. -DCMAKE_BUILD_TYPE=Release -DCMAKE_POLICY_VERSION_MINIMUM=3.5 > cmake.log
make -j"$(nproc)" console_solver > make.log
echo "built: $(pwd)/console_solver"
