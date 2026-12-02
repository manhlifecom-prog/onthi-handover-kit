#!/usr/bin/env bash
# Quét bộ kit tìm khóa/email/SĐT/URL nội bộ trước commit. Thoát 1 nếu thấy nghi vấn.
# Bỏ qua chính các tệp máy quét (chứa mẫu regex).
cd "$(dirname "$0")/.." || exit 2
P='eyJ[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{16,}|sk_live|rk_live|service_role["'"'"']?\s*[:=]\s*["'"'"'][^"'"'"' ]+|[a-z0-9]{20}\.supabase\.co|AKIA[0-9A-Z]{16}|-----BEGIN|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}|(\+84|\b0)[35789][0-9]{8}\b|crm\.manh|manh\.marketing|NGUYEN VAN'
if git ls-files -co --exclude-standard | grep -vE '(^|/)scripts/scan-secrets\.sh$' | xargs grep -nEI "$P" 2>/dev/null; then
  echo "NGHI VAN: xem cac dong tren"; exit 1
fi
echo "Sach: khong thay mau khoa/email/SDT/URL noi bo"
