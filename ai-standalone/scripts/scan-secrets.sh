#!/usr/bin/env bash
# Quét bí mật/thông tin riêng trước khi đưa gói lên repo public. Thoát 1 nếu có dấu hiệu.
set -u
cd "$(dirname "$0")/.."
PATTERN='eyJ[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{16,}|sk_live|rk_live|AKIA[0-9A-Z]{16}|crm\.thayvinhtoan|crm\.manh|manh\.marketing|osqfydttjcjdjiwiqzjl|yohoomcfkapthyztcyne|supabase\.co|\b0[1-9][0-9]{8}\b|@gmail\.com|NGUYEN VAN|crm_thay_vinh|SePay|sepay'
hits=$(git ls-files -co --exclude-standard | grep -v '^scripts/scan-secrets.sh$' | xargs grep -nEI "$PATTERN" 2>/dev/null)
if [ -n "$hits" ]; then echo "$hits" | cut -c1-160; echo "SCAN: FAIL"; exit 1; fi
echo "SCAN: PASS"
