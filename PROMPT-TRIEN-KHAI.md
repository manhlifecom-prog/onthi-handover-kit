# PROMPT triển khai — CHẾ ĐỘ TỰ LÀM (đã chốt 02/12/2026)

File này GHI ĐÈ mọi điểm "DỪNG, chờ duyệt" ở các file khác trong kit (SKILL.md, PLAN.md). Chỉ dừng ở các trường hợp ghi trong mục DỪNG bên dưới. Phải làm tới khi XONG theo tiêu chí hoàn thành, không dừng giữa chừng để báo tiến độ.

## Nhiệm vụ
Chạy web ôn thi ra **https://thayvinh.vn** trên hosting **Mắt Bão Vibe Host**, dùng **Supabase của người dùng (Thầy Vinh)**.
Mã nguồn: repo `manhlifecom-prog/vercel-elearning`, nhánh `onthi-live-giao-dien-cu-20261202` (HEAD phải là `9a28a16`).
Đây là bản NHÂN BẢN RIÊNG, chạy độc lập; hệ thống hiện tại của anh Mạnh (onthi.thayvinhtoan.vn, Supabase, CRM) giữ nguyên, không đụng. PHẠM VI chỉ gồm: (1) ĐĂNG NHẬP, (2) CHAT AI `/hoc/ai`, (3) QUẢN TRỊ AI (`/hoc/admin` phần AI: giáo viên AI, tài liệu luyện tập, người dùng/quyền cần cho quản trị AI). MỌI THỨ KHÁC (khóa học, video, tài liệu, bài kiểm tra, tiến độ, thanh toán khóa học, thông báo, đăng nhập Google) ẨN khỏi menu và route; sau đăng nhập vào thẳng `/hoc/ai`. Giữ nguyên giao diện và đường dẫn `/hoc` của các phần còn lại.
Chat AI và dịch vụ ngoài (CRM `CRM_API_ORIGIN`, thanh toán AI) giữ cách kết nối về hệ thống của anh Mạnh; khóa do anh Mạnh gửi riêng. KHÔNG dùng Cloudflare/video: không cấu hình 5 biến `CLOUDFLARE_*` (mã tự coi là "chưa cấu hình", web không sập), ẩn các mục xem/tải video.

## Được tự làm, không cần hỏi
- Kết nối Supabase qua connector (nếu không có connector: dùng Supabase CLI hoặc hướng dẫn người dùng thao tác dashboard rồi tiếp tục). Tạo project nếu chưa có, region Singapore.
- Chạy migration theo thứ tự (PLAN mục 5) trên project MỚI RỖNG. Bảng/chính sách nào repo thiếu migration (vd `elearning_consultation_requests`, policy bucket `thay-vinh__ai-knowledge`): tự viết migration tối thiểu từ cách mã dùng bảng đó, ghi lại; nếu không suy ra được thì ẩn tính năng đó và ghi vào báo cáo, KHÔNG dừng.
- Cấu hình Auth: Site URL và Redirect URL `https://thayvinh.vn` (+ `/hoc/auth/callback`, `/hoc/**`), tắt đăng nhập Google, giữ email xác nhận và quên mật khẩu bằng bộ gửi mặc định của Supabase.
- Tạo **tài khoản quản trị đầu tiên**: hỏi người dùng đúng 1 lần email quản trị, tạo và đặt vai trò admin theo cách mã nhận quyền (đọc `src/lib/auth.ts`); mật khẩu người dùng tự đặt, không in ra chat.
- Cấu hình Vibe Host (Node.js App hoặc SSH hoặc Git deploy), nhập biến môi trường vào panel/.env cục bộ (xem `config/.env.example`; chỉ tên biến). Sửa chỗ ghi cứng domain (PLAN 3.6) sang thayvinh.vn, chạy test/build, deploy, gắn tên miền, bật SSL, kiểm HTTP→HTTPS và www→gốc.
- Gặp lỗi: tự sửa và thử lại (tối đa 3 hướng khác nhau cho cùng một lỗi) rồi mới dừng.

## DỪNG và hỏi người dùng CHỈ KHI
1. `thayvinh.vn` đang chạy web hoặc email khác: chụp lại bản ghi DNS hiện có, KHÔNG đè, KHÔNG xóa MX/TXT; hỏi chạy ở gốc hay tên miền con.
2. Vibe Host KHÔNG chạy được Node/SSR/stream 120 giây: báo kết quả 12 phép thử và đề xuất phương án B (PLAN mục 4: host trên Vercel của thầy, Mắt Bão giữ tên miền), chờ chọn.
3. Việc tốn thêm tiền ngoài gói hiện có.
4. Cần người dùng đăng nhập panel, dán khóa, hoặc thao tác chỉ chủ tài khoản làm được (thêm bản ghi DNS, nhập khóa). Nói rõ làm gì, chờ họ xong rồi tiếp tục.
5. Cần khóa của anh Mạnh chưa có: liệt kê CHÍNH XÁC tên biến còn thiếu để người dùng xin anh Mạnh; phần chưa có khóa thì để tắt, tiếp tục các phần khác.

## Điều kiện bắt buộc trước khi báo XONG
0. PHẠM VI: menu chỉ còn Thầy Vinh AI và Quản trị AI; vào được quản trị AI bằng tài khoản admin, tạo/sửa giáo viên AI và tài liệu luyện tập chạy được. (kiểm trên bản chạy thật https://thayvinh.vn, báo ĐẠT/KHÔNG ĐẠT từng mục)
1. ĐĂNG NHẬP: đăng ký, đăng nhập email+mật khẩu, tải lại trang vẫn còn phiên, đăng xuất, quên mật khẩu (thư về đúng link thayvinh.vn), quyền học viên/quản trị đúng, vào được trang quản trị bằng tài khoản admin.
2. MƯỢT: đo thời gian tải trang đầu và chuyển trang (báo số), không lỗi console/server, 390px và 1440px đều ổn, không tràn ngang.
3. Chat AI: gửi 1 câu hỏi, nhận trả lời dạng dòng chảy không bị cắt. Nếu hệ thống anh Mạnh từ chối đăng nhập từ Supabase mới (rất có thể): ghi đúng mã lỗi và phản hồi, đánh dấu "CHỜ MẠNH sửa phía CRM", KHÔNG tự dựng lại AI, KHÔNG sửa CRM; các mục khác vẫn hoàn tất.
4. Video/Cloudflare: KHÔNG dùng. Không đặt biến `CLOUDFLARE_*`; các mục video ẩn hoặc báo "chưa có video", không lỗi console/server. Không tính là thiếu.
5. Web cũ onthi.thayvinhtoan.vn vẫn chạy bình thường (không đụng, không chuyển hướng).
6. Không có secret/mật khẩu/dữ liệu học viên trong repo hay trong chat (chạy `scripts/scan-secrets.sh`).

## Báo cáo cuối (tiếng Việt, ngắn)
- Đã làm / đã kiểm (lệnh, số đo, ảnh) / chưa kiểm.
- Bảng ĐẠT / KHÔNG ĐẠT / CHỜ MẠNH cho 6 điều kiện trên.
- Việc người dùng hoặc anh Mạnh còn phải làm (từng dòng, tên biến, bản ghi DNS).
- Cách quay lại: trỏ DNS về trạng thái cũ, web cũ vẫn chạy.

## Luật cứng
Không đưa secret/token/mật khẩu/dữ liệu học viên vào repo hoặc chat. Không tự cấp quyền cho người ngoài. Không xóa project Vercel/Supabase cũ. Điều không kiểm được ghi "CHƯA XÁC MINH", không bịa.
