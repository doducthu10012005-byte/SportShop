# Nghiệm thu Frontend Admin SportShop

Giai đoạn 8.5.7 tổng hợp kết quả của 8.5.6.1 và 8.5.6.2 trên nhánh `feature/frontend-foundation`. Phạm vi gồm giao diện quản trị, xác thực và các luồng liên thông Customer → Admin đã chạy trên Chromium theo API Contract v1.1. Tài liệu ghi nhận kết quả kiểm thử đã có tại mốc `ea40078`. [API Contract v1.1](revised/api-contract.md) · [Hướng dẫn Frontend](../frontend/README.md)

## Phạm vi chức năng và URL Development

Frontend dùng origin `https://localhost:5500`. Backend Development mặc định dùng `https://localhost:7132/api/v1`. Các URL dưới đây là đường dẫn tương đối trên origin Frontend. Mở `/admin/` để vào khu quản trị. Nếu chưa có phiên, giao diện chuyển đến trang đăng nhập dùng chung. [Cấu hình API](../frontend/js/config.js) · [Kiểm soát phiên quản trị](../frontend/js/admin-session.js)

| Module | URL | Chức năng |
| --- | --- | --- |
| Dashboard | `/admin/` | Doanh thu theo ngày hoặc tháng, khoảng ngày theo giờ Việt Nam và tối đa 5 đơn mới nhất. |
| Sản phẩm | `/admin/catalog/` | Tìm kiếm theo tên hoặc SKU, lọc, phân trang, tạo sản phẩm với biến thể ban đầu, sửa và ẩn sản phẩm. |
| Danh mục | `/admin/catalog/?view=categories` | Xem, thêm, sửa và ẩn danh mục theo ràng buộc tham chiếu. |
| Thương hiệu | `/admin/catalog/?view=brands` | Xem, thêm, sửa và ẩn thương hiệu theo ràng buộc tham chiếu. |
| Biến thể và ảnh | `/admin/catalog/manage/?productId={productId}` | Thêm biến thể, sửa SKU, giá và trạng thái, ngừng bán, tải ảnh, đặt ảnh đại diện khi tải lên và xóa tham chiếu ảnh. |
| Tồn kho | `/admin/catalog/manage/?view=inventory` | Tìm theo tên hoặc SKU, lọc tồn thấp hoặc hết hàng, nhập thêm, kiểm kê và xem lịch sử theo biến thể. |
| Đơn hàng | `/admin/orders/`, `/admin/orders/?id={orderId}` | Lọc, phân trang, xem snapshot và lịch sử, xác nhận đơn, chuyển giao hàng, xác nhận đã giao hoặc hủy theo trạng thái. |
| Thanh toán và hoàn tiền | `/admin/orders/?view=payments`, `/admin/orders/?id={orderId}&view=payments` | Xem thanh toán theo đơn, lọc `RefundPending`, ghi nhận chuyển khoản và xác nhận đã hoàn tiền ngoài hệ thống. |
| Khách hàng | `/admin/customers/`, `/admin/customers/?id={userId}` | Tìm theo tên, email hoặc số điện thoại, lọc trạng thái, xem số đơn và chi tiêu, khóa hoặc mở khóa tài khoản Customer. |

Mốc triển khai theo lịch sử Git gồm Dashboard `cf7a881`, Catalog `bc20465`, biến thể/kho/ảnh `44b5428`, Orders `2ad603e`, Payments/Refunds `4eca28e`, Customers `734c5d7` và hồi quy liên thông `ea40078`.

## API Backend được sử dụng

Tất cả đường dẫn trong bảng dùng tiền tố `/api/v1`. Các API `/admin/*` yêu cầu vai trò Admin. [API Contract v1.1](revised/api-contract.md) · [Controllers Backend](../backend/SportShop.Api/Controllers/)

| Module | Method và đường dẫn sau `/api/v1` |
| --- | --- |
| Đăng nhập và phiên | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /users/me`, `PUT /users/me/password` |
| Dashboard | `GET /admin/statistics/revenue` với `from`, `to`, `groupBy`. `GET /admin/orders` lấy 5 đơn mới nhất với `page=1`, `pageSize=5`, `sort=-createdAt`. |
| Sản phẩm | `GET /admin/products`, `POST /admin/products`, `GET /admin/products/{productId}`, `PUT /admin/products/{productId}`, `DELETE /admin/products/{productId}` |
| Danh mục | `GET /admin/categories`, `POST /admin/categories`, `PUT /admin/categories/{id}`, `DELETE /admin/categories/{id}` |
| Thương hiệu | `GET /admin/brands`, `POST /admin/brands`, `PUT /admin/brands/{id}`, `DELETE /admin/brands/{id}` |
| Biến thể | `POST /admin/products/{productId}/variants`, `PUT /admin/products/{productId}/variants/{variantId}`, `DELETE /admin/products/{productId}/variants/{variantId}`. Form chọn kích thước và màu từ `GET /sizes`, `GET /colors`. |
| Ảnh | `POST /admin/products/{productId}/images` dùng `multipart/form-data`, `DELETE /admin/products/{productId}/images/{imageId}`. Danh sách ảnh và biến thể lấy từ chi tiết sản phẩm. |
| Tồn kho | `GET /admin/inventory`, `POST /admin/inventory/{variantId}/adjustments`, `GET /admin/inventory/{variantId}/transactions` |
| Đơn hàng, thanh toán và hoàn tiền | `GET /admin/orders`, `GET /admin/orders/{orderId}`, `PUT /admin/orders/{orderId}/status`, `PUT /admin/orders/{orderId}/payment`, `PUT /admin/orders/{orderId}/refund` |
| Khách hàng | `GET /admin/customers`, `GET /admin/customers/{userId}`, `PUT /admin/customers/{userId}/status` |

Luồng Customer dùng API đăng ký, danh mục công khai, giỏ hàng, phương thức thanh toán và đơn hàng. Ca liên thông tạo đơn qua `POST /orders`, đọc lại ở trang Customer Orders và đối chiếu cùng đơn trên Admin. [API Contract v1.1, mục 5–7](revised/api-contract.md#5-nhóm-api-xác-thực-auth)

## Kết quả kiểm thử đã ghi nhận

### 8.5.6.1 · Chromium với API giả lập

**502/502 PASS** gồm 409 kiểm tra của 11 bộ hồi quy và 93 kiểm tra liên thông Admin. Kịch bản và lệnh chạy được lưu trong repository. Số PASS lấy từ báo cáo của lượt 8.5.6.1. [Hướng dẫn chạy](../frontend/README.md#kiểm-thử-chromium-với-api-giả-lập) · [Kịch bản liên thông](../frontend/tests/admin_full_browser.js)

| Bộ kiểm thử | PASS | Bộ kiểm thử | PASS |
| --- | ---: | --- | ---: |
| Authentication | 35 | Admin Dashboard | 38 |
| Public Catalog | 46 | Admin Catalog | 48 |
| Cart | 32 | Admin Variants, Inventory & Images | 41 |
| Checkout | 35 | Admin Orders | 35 |
| Customer Orders | 33 | Admin Payments & Refunds | 33 |
| Admin Customers | 33 | Admin Full Regression | 93 |

### 8.5.6.2 · Chromium với Backend và SQL Server thật

**76/76 PASS** theo báo cáo cuối. Kết quả tổng hợp các ca đạt qua nhiều chặng, có đối soát SQL giữa các chặng. Các lần dừng do kịch bản tạm đã được xử lý và ca tương ứng được xác minh lại. Backend và Frontend thử chạy qua hai origin HTTPS localhost `7142` và `5510`, dùng database SQL Server riêng với đúng hai migration và dữ liệu giả. Database, tệp upload và báo cáo tạm đã được dọn sau phê duyệt. `SportShopDb` không được truy cập. Kết quả của lượt này được ghi theo báo cáo kiểm thử và báo cáo dọn môi trường trong phiên làm việc.

| Luồng | PASS | Bằng chứng đã ghi nhận |
| --- | ---: | --- |
| Authentication và phiên nhiều tab | 30 | Đăng ký, đăng nhập, refresh, chặn Customer và khách ở Admin, cưỡng chế đổi mật khẩu, thu hồi token cũ khi đổi mật khẩu, xóa dữ liệu cũ khi đăng xuất và đổi tài khoản. Kiểm tra giao diện ở 360, 390, 768 và 1440 px. |
| Catalog, Inventory và Images | 7 | Tạo sản phẩm và biến thể, nhập kho, đọc lịch sử, upload PNG vào thư mục cô lập và xóa tham chiếu ảnh. Đổi giá giữ nguyên snapshot đơn cũ. |
| Cart và Checkout | 10 | Customer tìm sản phẩm, thêm giỏ, đặt COD và chuyển khoản. Checkout thành công trừ đúng tồn kho, lưu snapshot và xóa giỏ. Bấm đúp chỉ gửi một POST trong ca đo request. |
| Customer Orders và Admin Orders | 9 | Customer thấy trạng thái mới. Ở ca tranh chấp, Admin xác nhận trước và Customer hủy nhận 409. Admin hủy sau đó, tồn kho chỉ được hoàn một lần. |
| Payments và Refunds | 7 | COD chuyển `Paid` khi giao hàng. Chuyển khoản sai tiền bị từ chối. Khoản hợp lệ lưu tiền, mã giao dịch và `PaidAt`. Hai Admin xác nhận hoàn tiền chỉ tạo một mốc `RefundedAt`. Khi mất phản hồi, giao diện dùng `GET` đối chiếu, không gửi lại `PUT`. |
| Dashboard | 5 | Số liệu khớp SQL, nhóm ngày/tháng theo giờ Việt Nam, danh sách đơn mới và khoảng ngày không có dữ liệu. |
| Customers | 3 | Thống kê hồ sơ khớp SQL. Khóa chặn đăng nhập mới và thu hồi refresh token. Mở khóa khôi phục đăng nhập. Dữ liệu đơn, thanh toán và tồn kho giữ nguyên. |
| Trạng thái giao diện và lỗi | 5 | Loading, 404 và Checkout 500 có chủ đích khi thiếu cấu hình chuyển khoản. Lỗi 500 giữ nguyên giỏ, đơn, thanh toán và kho. |

Đối soát cuối có **3 đơn, 3 dòng đơn, 3 khoản thanh toán và 0 dòng giỏ**. SKU `E2E-M` còn **10** đơn vị theo sổ kho với 12 nhập, 4 bán và 2 hoàn. Không phát hiện mã đơn, mã giao dịch, khoản thanh toán hoặc dòng hoàn kho trùng. Một đơn COD đã giao đóng góp **400.000 ₫ tiền hàng, 30.000 ₫ phí vận chuyển và 430.000 ₫ tổng thanh toán**. Hai đơn hủy nằm ngoài doanh thu. Một đơn hủy có chuyển khoản `Refunded` sau khi ghi nhận hoàn tiền giả, đơn COD hủy có thanh toán `Failed`.

CORS chấp nhận origin thử được cấu hình và từ chối origin ngoài danh sách. Cookie refresh có `HttpOnly`, `Secure`, `SameSite=Strict`. Trình duyệt giữ access token trong bộ nhớ và chỉ dùng dấu phiên ngẫu nhiên trong `localStorage` để đồng bộ giữa các tab. [Mã xác thực Frontend](../frontend/js/auth.js) · [Controller xác thực](../backend/SportShop.Api/Controllers/AuthController.cs)

## Giới hạn Backend và rủi ro còn tồn tại

| Hạng mục | Hiện trạng và phạm vi |
| --- | --- |
| Thanh toán và hoàn tiền | COD được ghi nhận khi đơn sang `DELIVERED`. Admin đối chiếu chuyển khoản và thực hiện hoàn tiền bên ngoài SportShop. API chỉ ghi nhận đã hoàn đủ tiền, chưa hỗ trợ hoàn một phần hoặc hoàn trả sau giao hàng. Lượt thử không thực hiện giao dịch tài chính thật. |
| Quản lý tài khoản | Giai đoạn hiện tại có cơ chế khởi tạo Admin đầu tiên và đặt lại mật khẩu Admin bằng CLI. Khu Admin Customers chỉ quản lý trạng thái tài khoản Customer. API tạo thêm Admin chưa thuộc phạm vi. |
| Phiên sau khi khóa hoặc đăng xuất | Backend thu hồi refresh token. Access token đã cấp có thể còn hiệu lực đến hạn, mặc định tối đa 60 phút. Ca khóa Customer xác nhận hành vi này và quyền Admin vẫn bị từ chối. Đổi mật khẩu tăng `TokenVersion` để từ chối access token cũ. |
| Đồng bộ phiên ở trình duyệt khác | Đồng bộ nhiều tab đã xác minh trên Chromium. Khi trình duyệt thiếu Web Locks, refresh và logout chỉ được tuần tự hóa trong từng tab. |
| Dọn tệp ảnh | Xóa ảnh chỉ bỏ tham chiếu trong SQL để giữ ảnh mà đơn cũ có thể dùng. Mã nguồn hiện chưa đăng ký tác vụ xóa tệp không còn tham chiếu sau thời gian chờ theo thiết kế. Tệp bỏ tham chiếu có thể tích lũy trên đĩa. |
| Hết hạn chuyển khoản | Backend đã đăng ký tác vụ xử lý khoản chuyển khoản hết hạn. Tác vụ này nằm ngoài phạm vi kiểm chứng của lượt 8.5.6.2. |
| Nhật ký quản trị | Dấu vết xác nhận chuyển khoản và hoàn tiền được ghi vào nhật ký ứng dụng. Chứng cứ của lượt này tập trung vào các thay đổi nghiệp vụ trong SQL. Khả năng lưu giữ, truy xuất và giám sát nhật ký ở môi trường triển khai chưa được xác minh. |
| Kiểm chứng triển khai và vận hành | Bằng chứng hiện có đến từ Chromium, API giả lập và môi trường HTTPS localhost với SQL Server thử. Chưa có kết quả cho cấu hình triển khai đích, kiểm thử bảo mật và tải, giám sát, hoặc sao lưu và phục hồi. |

Nguồn đối chiếu các giới hạn và rủi ro. [API Contract v1.1](revised/api-contract.md) · [Tổng quan hệ thống](revised/system-overview.md) · [Thiết kế database](revised/database-design.md) · [Đăng ký dịch vụ Backend](../backend/SportShop.Api/Program.cs) · [Cấu hình JWT](../backend/SportShop.Api/Configuration/JwtOptions.cs) · [Ghi nhận chuyển khoản](../backend/SportShop.Api/CustomerOrders/BankTransferConfirmation.cs) · [Ghi nhận hoàn tiền](../backend/SportShop.Api/CustomerOrders/RefundConfirmation.cs)

## Kết luận nghiệm thu

**Đạt nghiệm thu Frontend Admin trong phạm vi các luồng đã kiểm thử.** Kết quả bao gồm phân quyền, điều hướng, xử lý lỗi và đối soát đơn hàng, thanh toán, tồn kho, doanh thu và tài khoản khách hàng. Đánh giá mức độ sẵn sàng Production cần bằng chứng kiểm thử triển khai, bảo mật và vận hành ở môi trường đích.
