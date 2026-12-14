set -eu
stage="${1:?}"
release="${2:?}"
keep_releases="${CYS_PDF_KEEP_RELEASES:-2}"
case "$stage" in /root/cys-pdf-*) ;; *) exit 2 ;; esac
case "$release" in *[!0-9-]*|'') exit 2 ;; esac
case "$keep_releases" in *[!0-9]*|''|0|1) keep_releases=2 ;; esac
test -f "$stage/worker.tar.gz"
if ! test -x /opt/cys-node/bin/node; then
  version="$(curl -fsS https://nodejs.org/dist/index.json | python3 -c 'import json,sys; print(next(x["version"] for x in json.load(sys.stdin) if x["version"].startswith("v24.") and x["lts"]))')"
  archive="node-$version-linux-x64.tar.xz"
  curl -fsS "https://nodejs.org/dist/$version/$archive" -o "$stage/$archive"
  curl -fsS "https://nodejs.org/dist/$version/SHASUMS256.txt" -o "$stage/SHASUMS256.txt"
  (cd "$stage" && grep " $archive$" SHASUMS256.txt | sha256sum -c -)
  install -d /opt/cys-node
  tar -xJf "$stage/$archive" -C /opt/cys-node --strip-components=1
fi
export PATH="/opt/cys-node/bin:$PATH"
id cys-pdf >/dev/null 2>&1 || useradd --system --home /var/lib/cys-pdf --shell /usr/sbin/nologin cys-pdf
install -d -o cys-pdf -g cys-pdf -m 0700 /var/lib/cys-pdf
target="/opt/cys-pdf/releases/$release"
install -d -m 0755 "$target" /opt/cys-pdf/browsers
tar -xzf "$stage/worker.tar.gz" -C "$target"
cd "$target"
npm ci --include=dev --no-audit --no-fund
PLAYWRIGHT_BROWSERS_PATH=/opt/cys-pdf/browsers node node_modules/playwright-core/cli.js install --with-deps chromium
chmod -R a+rX /opt/cys-pdf/browsers
if ! test -f /etc/cys-pdf.env; then
  umask 077
  python3 -c 'import secrets; print("CYS_PDF_WORKER_KEY="+secrets.token_hex(32)); print("CYS_PDF_ORIGINS=https://www.creceryser.edu.ar,https://creceryser.edu.ar,https://crecer-y-ser-ten.vercel.app")' > /etc/cys-pdf.env
fi
chmod 0600 /etc/cys-pdf.env
install -m 0644 "$stage/pdf-worker.service" /etc/systemd/system/cys-pdf.service
previous_target=""
if test -L /opt/cys-pdf/current; then
  previous_target="$(readlink -f /opt/cys-pdf/current || true)"
  printf '%s\n' "$previous_target" > "$stage/previous-release"
fi
ln -sfn "$target" /opt/cys-pdf/current
systemctl daemon-reload
systemctl enable cys-pdf
systemctl restart cys-pdf
attempt=0
until curl -fsS http://127.0.0.1:8093/health; do
  attempt=$((attempt + 1))
  test "$attempt" -lt 20 || exit 1
  sleep 1
done
active_target="$(readlink -f /opt/cys-pdf/current)"
rm -f "$stage/worker.tar.gz"
kept=0
find /opt/cys-pdf/releases -mindepth 1 -maxdepth 1 -type d -printf '%T@\t%p\n' | sort -nr | cut -f2- | while IFS= read -r release_dir; do
  if [ "$release_dir" = "$active_target" ] || { [ -n "$previous_target" ] && [ "$release_dir" = "$previous_target" ]; }; then
    kept=$((kept + 1))
    continue
  fi
  if [ "$kept" -lt "$keep_releases" ]; then
    kept=$((kept + 1))
    continue
  fi
  case "$release_dir" in
    /opt/cys-pdf/releases/*) rm -rf "$release_dir" ;;
  esac
done
for stale_stage in /root/cys-pdf-*; do
  if [ -d "$stale_stage" ] && [ "$stale_stage" != "$stage" ]; then
    rm -rf "$stale_stage"
  fi
done
node --version
