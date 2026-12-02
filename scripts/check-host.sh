#!/usr/bin/env bash
# Kiểm khả năng máy chủ đích (chạy qua SSH trên host). Chỉ đọc + tạo/xóa 1 tệp trong thư mục tạm.
# Không in biến môi trường, không đọc .env.
set -u
echo "== He dieu hanh"; uname -a 2>/dev/null
echo "== Node/npm"; for c in node npm npx pnpm pm2; do printf '%s: ' "$c"; command -v "$c" >/dev/null && "$c" -v 2>/dev/null || echo "KHONG CO"; done
echo "== RAM/CPU"; (free -m 2>/dev/null || vm_stat 2>/dev/null | head -5); (nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null)
echo "== Gioi han tien trinh"; ulimit -a 2>/dev/null | grep -Ei "memory|processes|open files|cpu"
echo "== Dung luong thu muc hien tai"; df -h . 2>/dev/null | tail -1
echo "== Ghi file"; T="$(mktemp 2>/dev/null || echo ./.write-test.$$)"; if echo ok > "$T" 2>/dev/null; then echo "ghi duoc ($T)"; rm -f "$T"; else echo "KHONG ghi duoc"; fi
echo "== Ket noi ra ngoai (chi ma HTTP)"
for u in https://registry.npmjs.org https://supabase.com https://api.cloudflare.com https://crm.thayvinhtoan.vn; do
  printf '%s -> ' "$u"; curl -s -o /dev/null -m 10 -w '%{http_code} %{time_total}s\n' "$u" || echo "loi"
done
echo "== Cong lang nghe hien co"; (ss -ltn 2>/dev/null || netstat -ltn 2>/dev/null) | head -15
echo "Xong. Ghi ket qua vao bao cao, kem ten goi Vibe Host."
