#!/usr/bin/env bash
set -euo pipefail
umask 077

PB_ROOT="${PB_ROOT:-/root/pb}"
BACKUP_DIR="${BACKUP_DIR:-/root/pb/automated_backups}"
KEY_FILE="${KEY_FILE:-/etc/cys-backup.key}"
RCLONE_REMOTE="${RCLONE_REMOTE:-gdrive:Crecer-y-Ser-Backups}"
LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-14}"
REMOTE_DAILY_RETENTION_DAYS="${REMOTE_DAILY_RETENTION_DAYS:-30}"
REMOTE_MONTHLY_RETENTION_DAYS="${REMOTE_MONTHLY_RETENTION_DAYS:-365}"
SKIP_REMOTE="${SKIP_REMOTE:-0}"
NOTIFY_SCRIPT="${NOTIFY_SCRIPT:-/usr/local/sbin/cys-vps-backup-notify.py}"
METRICS_STATE_FILE="${METRICS_STATE_FILE:-$BACKUP_DIR/.vps-health-state}"
DISK_WARN_PCT="${DISK_WARN_PCT:-80}"
DISK_DELTA_WARN_MB="${DISK_DELTA_WARN_MB:-250}"
STAGE_DIR=""
VPS_HEALTH_REPORT=""
VPS_HEALTH_WARNINGS=""

format_bytes_human() {
  LC_ALL=C awk -v b="${1:-0}" 'BEGIN {
    if (b >= 1073741824) printf "%.1fG", b / 1073741824
    else if (b >= 1048576) printf "%.0fM", b / 1048576
    else if (b > 0) printf "%.0fK", b / 1024
    else printf "0M"
  }'
}

read_state_value() {
  local key="$1"
  if [ -f "$METRICS_STATE_FILE" ]; then
    awk -F= -v k="$key" '$1 == k { print $2; exit }' "$METRICS_STATE_FILE" 2>/dev/null || true
  fi
}

is_uint() {
  case "${1:-}" in
    ''|*[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

collect_vps_health() {
  local persist_state="${1:-0}"
  local warnings=()
  local disk_line="no disponible"
  local memory_line="no disponible"

  local df_row=""
  df_row="$(LC_ALL=C df -B1 --output=size,used,avail,pcent / 2>/dev/null | tail -n 1 || true)"
  if [ -n "$df_row" ]; then
    local disk_total_bytes disk_used_bytes disk_avail_bytes disk_pct_raw disk_pct
    read -r disk_total_bytes disk_used_bytes disk_avail_bytes disk_pct_raw <<< "$df_row"
    disk_pct="${disk_pct_raw%%%}"

    if is_uint "$disk_total_bytes" && is_uint "$disk_used_bytes" && is_uint "$disk_avail_bytes" && is_uint "$disk_pct"; then
      local disk_used_h disk_total_h disk_avail_h
      disk_used_h="$(format_bytes_human "$disk_used_bytes")"
      disk_total_h="$(format_bytes_human "$disk_total_bytes")"
      disk_avail_h="$(format_bytes_human "$disk_avail_bytes")"

      local today yesterday last_date last_bytes baseline_date baseline_bytes
      today="$(date +%Y-%m-%d)"
      yesterday="$(date -d 'yesterday' +%Y-%m-%d 2>/dev/null || true)"
      last_date="$(read_state_value LAST_DATE)"
      last_bytes="$(read_state_value LAST_DISK_USED_BYTES)"
      baseline_date="$(read_state_value BASELINE_DATE)"
      baseline_bytes="$(read_state_value BASELINE_DISK_USED_BYTES)"

      local ref_bytes="" ref_date="" ref_label=""
      if [ "$last_date" = "$today" ]; then
        if is_uint "$baseline_bytes"; then
          ref_bytes="$baseline_bytes"
          ref_date="$baseline_date"
        elif is_uint "$last_bytes"; then
          ref_bytes="$last_bytes"
          ref_label="vs corrida anterior"
        fi
      elif is_uint "$last_bytes"; then
        ref_bytes="$last_bytes"
        ref_date="$last_date"
      fi

      local delta_text="sin referencia previa"
      if [ -n "$ref_bytes" ]; then
        if [ -z "$ref_label" ]; then
          if [ -n "$yesterday" ] && [ "$ref_date" = "$yesterday" ]; then
            ref_label="vs ayer"
          elif [ -n "$ref_date" ]; then
            ref_label="vs ${ref_date}"
          else
            ref_label="vs corrida anterior"
          fi
        fi

        local delta_bytes delta_mb delta_signed
        delta_bytes=$(( disk_used_bytes - ref_bytes ))
        delta_mb="$(LC_ALL=C awk -v d="$delta_bytes" 'BEGIN { printf "%d", int((d >= 0 ? d + 524288 : d - 524288) / 1048576) }')"
        if [ "$delta_mb" -gt 0 ]; then
          delta_signed="+${delta_mb} MB"
        else
          delta_signed="${delta_mb} MB"
        fi
        delta_text="${delta_signed} ${ref_label}"

        if [ "$delta_mb" -ge "$DISK_DELTA_WARN_MB" ]; then
          warnings+=("Crecimiento de disco +${delta_mb} MB (>= ${DISK_DELTA_WARN_MB} MB)")
        fi
      fi

      if [ "$disk_pct" -ge "$DISK_WARN_PCT" ]; then
        warnings+=("Disco al ${disk_pct}% (>= ${DISK_WARN_PCT}%)")
      fi

      disk_line="${disk_used_h} / ${disk_total_h} usados (${disk_pct}%) | Libre: ${disk_avail_h} (${delta_text})"

      if [ "$persist_state" = "1" ] && [ -d "$(dirname "$METRICS_STATE_FILE")" ]; then
        local next_baseline_date="$baseline_date"
        local next_baseline_bytes="$baseline_bytes"
        if [ "$last_date" != "$today" ] && is_uint "$last_bytes"; then
          next_baseline_date="$last_date"
          next_baseline_bytes="$last_bytes"
        fi
        local state_tmp="${METRICS_STATE_FILE}.tmp.$$"
        if cat > "$state_tmp" <<EOF
LAST_DATE=${today}
LAST_DISK_USED_BYTES=${disk_used_bytes}
BASELINE_DATE=${next_baseline_date}
BASELINE_DISK_USED_BYTES=${next_baseline_bytes}
EOF
        then
          mv -f "$state_tmp" "$METRICS_STATE_FILE" || rm -f "$state_tmp"
        else
          rm -f "$state_tmp"
        fi
      fi
    fi
  fi

  local swap_row="" swap_text="Swap no disponible"
  swap_row="$(LC_ALL=C free -b 2>/dev/null | awk '$1 == "Swap:" { print $2, $3; exit }' || true)"
  if [ -n "$swap_row" ]; then
    local swap_total_bytes swap_used_bytes
    read -r swap_total_bytes swap_used_bytes <<< "$swap_row"
    if is_uint "$swap_total_bytes" && is_uint "$swap_used_bytes"; then
      if [ "$swap_total_bytes" -gt 0 ]; then
        local swap_pct swap_used_h swap_total_h
        swap_pct=$(( swap_used_bytes * 100 / swap_total_bytes ))
        swap_used_h="$(format_bytes_human "$swap_used_bytes")"
        swap_total_h="$(format_bytes_human "$swap_total_bytes")"
        swap_text="Swap ${swap_used_h} / ${swap_total_h} (${swap_pct}%)"
      else
        swap_text="Swap no configurado"
      fi
    fi
  fi

  local oom_count="0"
  oom_count="$( (journalctl -k --since "24 hours ago" --no-pager 2>/dev/null || true) | awk 'tolower($0) ~ /out of memory: killed process [0-9]+/ { c++ } END { print c + 0 }' )"
  if ! is_uint "$oom_count"; then
    oom_count="0"
  fi
  if [ "$oom_count" -gt 0 ]; then
    warnings+=("${oom_count} OOM kill en las ultimas 24h")
  fi

  memory_line="${swap_text} | OOM 24h: ${oom_count}"

  VPS_HEALTH_WARNINGS=""
  if [ "${#warnings[@]}" -gt 0 ]; then
    local idx
    for idx in "${!warnings[@]}"; do
      if [ "$idx" -gt 0 ]; then
        VPS_HEALTH_WARNINGS="${VPS_HEALTH_WARNINGS}; "
      fi
      VPS_HEALTH_WARNINGS="${VPS_HEALTH_WARNINGS}${warnings[$idx]}"
    done
  fi

  VPS_HEALTH_REPORT="Salud del VPS:
Disco (/): ${disk_line}
Memoria: ${memory_line}"
  if [ -n "$VPS_HEALTH_WARNINGS" ]; then
    VPS_HEALTH_REPORT="${VPS_HEALTH_REPORT}
Avisos: ${VPS_HEALTH_WARNINGS}"
  fi
}

send_notification() {
  local status="$1"
  local body="$2"
  if [ -x "$NOTIFY_SCRIPT" ]; then
    "$NOTIFY_SCRIPT" "$status" "$body" || true
  fi
}

cleanup_stage() {
  if [ -n "$STAGE_DIR" ] && [ -d "$STAGE_DIR" ]; then
    rm -rf "$STAGE_DIR"
  fi
  STAGE_DIR=""
}

on_error() {
  local exit_code="$?"
  local line_no="$1"
  trap - ERR
  set +e
  collect_vps_health 0
  send_notification "ERROR" "Fallo el backup automatico del VPS Crecer y Ser.
Fecha: $(date -Is)
Host: $(hostname -f 2>/dev/null || hostname)
Linea: ${line_no}
Codigo de salida: ${exit_code}
Revisar logs: journalctl -u cys-backup.service -n 50 --no-pager

${VPS_HEALTH_REPORT}"
  exit "$exit_code"
}

trap cleanup_stage EXIT
trap 'on_error $LINENO' ERR

if [ ! -s "$KEY_FILE" ]; then
  echo "Missing or empty encryption key file: $KEY_FILE" >&2
  exit 1
fi

if [ ! -f "$PB_ROOT/pb_data/data.db" ]; then
  echo "Missing PocketBase database: $PB_ROOT/pb_data/data.db" >&2
  exit 1
fi

install -d -m 0700 "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
DAY_OF_MONTH="$(date +%d)"
BASENAME="cys-vps-backup-${TIMESTAMP}.tar.zst.enc"
STAGE_DIR="$(mktemp -d /tmp/cys-backup-XXXXXX)"
PAYLOAD_DIR="$STAGE_DIR/payload"

mkdir -p "$PAYLOAD_DIR/pb_data" "$PAYLOAD_DIR/infra" "$PAYLOAD_DIR/secrets"

sqlite3 "$PB_ROOT/pb_data/data.db" ".timeout 30000" ".backup '$PAYLOAD_DIR/pb_data/data.db'"

INTEGRITY="$(sqlite3 "$PAYLOAD_DIR/pb_data/data.db" "PRAGMA integrity_check;")"
if [ "$INTEGRITY" != "ok" ]; then
  echo "SQLite integrity check failed: $INTEGRITY" >&2
  exit 1
fi

if [ -d "$PB_ROOT/pb_data/storage" ]; then
  cp -a "$PB_ROOT/pb_data/storage" "$PAYLOAD_DIR/pb_data/storage"
fi

if [ -d "$PB_ROOT/pb_hooks" ]; then
  cp -a "$PB_ROOT/pb_hooks" "$PAYLOAD_DIR/pb_hooks"
fi

if [ -d "$PB_ROOT/pb_migrations" ]; then
  cp -a "$PB_ROOT/pb_migrations" "$PAYLOAD_DIR/pb_migrations"
fi

for infra_file in \
  /etc/caddy/Caddyfile \
  /etc/systemd/system/pocketbase.service \
  /etc/systemd/system/cys-pdf.service \
  /etc/cys-pdf.env; do
  if [ -f "$infra_file" ]; then
    cp -a "$infra_file" "$PAYLOAD_DIR/infra/$(basename "$infra_file")"
  fi
done

if [ -f "$PB_ROOT/teacher-link.env" ]; then
  cp -a "$PB_ROOT/teacher-link.env" "$PAYLOAD_DIR/secrets/teacher-link.env"
fi

PB_VERSION="$("$PB_ROOT/pocketbase" --version 2>/dev/null || echo unknown)"
cat > "$PAYLOAD_DIR/manifest.json" <<EOF
{
  "created_at_iso": "$(date -Is)",
  "created_at_utc": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "hostname": "$(hostname -f 2>/dev/null || hostname)",
  "pocketbase_version": "$PB_VERSION",
  "format": "tar.zst.enc",
  "cipher": "aes-256-cbc-pbkdf2-sha256-200000"
}
EOF

(
  cd "$PAYLOAD_DIR"
  find . -type f ! -name 'sha256sums.txt' | sort | xargs sha256sum > sha256sums.txt
)

PLAIN_ARCHIVE="$STAGE_DIR/bundle.tar.zst"
ENC_ARCHIVE="$STAGE_DIR/$BASENAME"
SHA_FILE="$STAGE_DIR/${BASENAME}.sha256"

tar --zstd -cf "$PLAIN_ARCHIVE" -C "$PAYLOAD_DIR" .
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -md sha256 \
  -pass "file:$KEY_FILE" \
  -in "$PLAIN_ARCHIVE" \
  -out "$ENC_ARCHIVE"

(
  cd "$STAGE_DIR"
  sha256sum "$BASENAME" > "$SHA_FILE"
)

install -m 0600 "$ENC_ARCHIVE" "$BACKUP_DIR/$BASENAME"
install -m 0600 "$SHA_FILE" "$BACKUP_DIR/${BASENAME}.sha256"

find "$BACKUP_DIR" -maxdepth 1 -type f \
  \( -name 'cys-vps-backup-*.tar.zst.enc' -o -name 'cys-vps-backup-*.tar.zst.enc.sha256' \) \
  -mtime +"$LOCAL_RETENTION_DAYS" -delete

if [ "$SKIP_REMOTE" != "1" ]; then
  rclone mkdir "$RCLONE_REMOTE/daily"
  rclone mkdir "$RCLONE_REMOTE/monthly"
  rclone copy "$BACKUP_DIR/$BASENAME" "$RCLONE_REMOTE/daily"
  rclone copy "$BACKUP_DIR/${BASENAME}.sha256" "$RCLONE_REMOTE/daily"
  if [ "$DAY_OF_MONTH" = "01" ]; then
    rclone copy "$BACKUP_DIR/$BASENAME" "$RCLONE_REMOTE/monthly"
    rclone copy "$BACKUP_DIR/${BASENAME}.sha256" "$RCLONE_REMOTE/monthly"
  fi
  rclone delete --min-age "${REMOTE_DAILY_RETENTION_DAYS}d" "$RCLONE_REMOTE/daily"
  rclone delete --min-age "${REMOTE_MONTHLY_RETENTION_DAYS}d" "$RCLONE_REMOTE/monthly"
fi

ARCHIVE_SIZE="$(du -h "$BACKUP_DIR/$BASENAME" | awk '{print $1}')"
REMOTE_STATUS="omitido (SKIP_REMOTE=1)"
if [ "$SKIP_REMOTE" != "1" ]; then
  REMOTE_STATUS="subido a ${RCLONE_REMOTE}/daily"
  if [ "$DAY_OF_MONTH" = "01" ]; then
    REMOTE_STATUS="${REMOTE_STATUS} y monthly"
  fi
fi

cleanup_stage
collect_vps_health 1 || true

NOTIFY_STATUS="OK"
if [ -n "$VPS_HEALTH_WARNINGS" ]; then
  NOTIFY_STATUS="OK - AVISO"
fi

send_notification "$NOTIFY_STATUS" "Backup diario del VPS Crecer y Ser completado correctamente.
Fecha: $(date -Is)
Host: $(hostname -f 2>/dev/null || hostname)
Archivo: ${BASENAME}
Tamano cifrado: ${ARCHIVE_SIZE}
SQLite integrity_check: ok
Google Drive: ${REMOTE_STATUS}

${VPS_HEALTH_REPORT}"

echo "Backup completed: $BACKUP_DIR/$BASENAME ($ARCHIVE_SIZE)"
