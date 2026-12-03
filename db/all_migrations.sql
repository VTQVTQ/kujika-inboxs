BEGIN;

-- ===== 0000_init.sql =====
CREATE TYPE "public"."InboxStatus" AS ENUM('PENDING', 'DONE', 'RETURNED', 'CANCELLED');
CREATE TYPE "public"."RequestPriority" AS ENUM('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "public"."StepRole" AS ENUM('CONFIRM', 'DECIDE');
CREATE TABLE "approval_inbox" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_system" text NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"step_no" integer NOT NULL,
	"role" "StepRole" NOT NULL,
	"assignee_account" text NOT NULL,
	"status" "InboxStatus" NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"requester_name" text NOT NULL,
	"priority" "RequestPriority" DEFAULT 'LOW' NOT NULL,
	"deep_link" text NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"submitted_at" timestamp (6) with time zone NOT NULL,
	"acted_at" timestamp (6) with time zone,
	"source_version" timestamp (6) with time zone NOT NULL,
	CONSTRAINT "approval_inbox_step_no_positive" CHECK ("approval_inbox"."step_no" > 0)
);
CREATE TABLE "inbox_systems" (
	"key" text PRIMARY KEY NOT NULL,
	"name_vi" text NOT NULL,
	"name_ja" text NOT NULL,
	"base_url" text NOT NULL,
	"token_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "approval_inbox" ADD CONSTRAINT "approval_inbox_source_system_inbox_systems_key_fk" FOREIGN KEY ("source_system") REFERENCES "public"."inbox_systems"("key") ON DELETE restrict ON UPDATE no action;
CREATE UNIQUE INDEX "approval_inbox_source_step_key" ON "approval_inbox" USING btree ("source_system","source_id","step_no");
CREATE INDEX "approval_inbox_assignee_status_idx" ON "approval_inbox" USING btree ("assignee_account","status","submitted_at","id");
-- ===== 0001_comments.sql =====
-- Mô tả bảng / cột (sinh từ chú thích trong db/schema.ts)
COMMENT ON TABLE "inbox_systems" IS 'Hệ thống nguồn đã đăng ký (kho, ...). Chỉ hệ thống có mã (token) riêng mới ghi được việc của chính nó. Đăng ký / sửa qua API quản trị /api/v1/systems; không lưu token, chỉ lưu bản băm.';
COMMENT ON COLUMN "inbox_systems"."key" IS 'Khóa hệ thống (chữ thường, số, gạch dưới / gạch ngang). VD: kho';
COMMENT ON COLUMN "inbox_systems"."name_vi" IS 'Tên hiển thị tiếng Việt';
COMMENT ON COLUMN "inbox_systems"."name_ja" IS 'Tên hiển thị tiếng Nhật';
COMMENT ON COLUMN "inbox_systems"."base_url" IS 'Địa chỉ gốc (không có "/" cuối) của hệ thống, ghép với deep_link để mở việc ở tab mới. VD: http://kho.fivestar.local:3000';
COMMENT ON COLUMN "inbox_systems"."token_hash" IS 'SHA-256 (hex) của mã API của hệ thống; mã gốc chỉ hiện một lần khi tạo / đổi';
COMMENT ON COLUMN "inbox_systems"."is_active" IS 'false = hệ thống tạm ngưng: không nhận dữ liệu mới và không hiện việc trên trang';
COMMENT ON COLUMN "inbox_systems"."created_at" IS 'Lúc đăng ký';
COMMENT ON COLUMN "inbox_systems"."updated_at" IS 'Lúc sửa gần nhất';
COMMENT ON TABLE "approval_inbox" IS 'Hộp việc cần xử lý: mỗi dòng là một bước duyệt gán cho một người, do hệ thống nguồn gửi sang. Chỉ là bản sao tóm tắt để hiển thị và chuyển sang hệ thống gốc xử lý; dữ liệu nghiệp vụ và việc duyệt vẫn ở hệ thống gốc. Ghi qua lib/store.ts (API /api/v1), không ghi tay.';
COMMENT ON COLUMN "approval_inbox"."id" IS 'Mã tự tăng';
COMMENT ON COLUMN "approval_inbox"."source_system" IS 'Hệ thống nguồn (inbox_systems.key)';
COMMENT ON COLUMN "approval_inbox"."source_type" IS 'Loại đối tượng ở hệ thống nguồn. VD: IN, OUT, SUPPLY';
COMMENT ON COLUMN "approval_inbox"."source_id" IS 'Mã đối tượng (đề nghị) ở hệ thống nguồn';
COMMENT ON COLUMN "approval_inbox"."step_no" IS 'Thứ tự bước duyệt trong đề nghị, bắt đầu từ 1';
COMMENT ON COLUMN "approval_inbox"."role" IS 'Vai trò của bước: CONFIRM / DECIDE';
COMMENT ON COLUMN "approval_inbox"."assignee_account" IS 'Tài khoản AD người được giao, viết thường (không kèm domain)';
COMMENT ON COLUMN "approval_inbox"."status" IS 'Trạng thái việc';
COMMENT ON COLUMN "approval_inbox"."code" IS 'Số chứng từ để hiển thị. VD: ĐN-XĐ-202610-002';
COMMENT ON COLUMN "approval_inbox"."title" IS 'Tiêu đề / nội dung ngắn để hiển thị';
COMMENT ON COLUMN "approval_inbox"."requester_name" IS 'Tên người đề nghị (chỉ để hiển thị)';
COMMENT ON COLUMN "approval_inbox"."priority" IS 'Mức độ ưu tiên: LOW / MEDIUM / HIGH';
COMMENT ON COLUMN "approval_inbox"."deep_link" IS 'Đường dẫn tương đối tới màn xử lý ở hệ thống nguồn (ghép với base_url của hệ thống). VD: /de-nghi/12';
COMMENT ON COLUMN "approval_inbox"."summary" IS 'Tóm tắt ngắn (số dòng, tổng số lượng...)';
COMMENT ON COLUMN "approval_inbox"."submitted_at" IS 'Lúc đề nghị được gửi';
COMMENT ON COLUMN "approval_inbox"."acted_at" IS 'Lúc bước này được xử lý';
COMMENT ON COLUMN "approval_inbox"."source_version" IS 'Mốc thời gian của lần đồng bộ đã ghi dòng này; bản đồng bộ cũ hơn bị bỏ qua';

-- ===== 0002_inline_act.sql =====
ALTER TABLE "inbox_systems" ADD COLUMN "inline_act" boolean DEFAULT false NOT NULL;
ALTER TABLE "inbox_systems" ADD COLUMN "action_secret_version" integer DEFAULT 1 NOT NULL;
COMMENT ON COLUMN "inbox_systems"."inline_act" IS 'true = cho xử lý (xác nhận / phê duyệt / trả lại) ngay trên hộp việc bằng cách gọi API của hệ thống nguồn; false = chỉ xem và mở hệ thống gốc';
COMMENT ON COLUMN "inbox_systems"."action_secret_version" IS 'Phiên bản bí mật ký lời gọi xử lý: bí mật suy ra từ INBOX_SIGNING_KEY + khóa hệ thống + phiên bản; tăng số này để đổi bí mật (bí mật cũ hết hiệu lực)';

-- ===== 0003_route.sql =====
ALTER TABLE "approval_inbox" ADD COLUMN "route" jsonb DEFAULT '[]'::jsonb NOT NULL;
-- ===== 0004_lines.sql =====
ALTER TABLE "approval_inbox" ADD COLUMN "lines" jsonb DEFAULT '[]'::jsonb NOT NULL;
-- ===== 0005_feedback.sql =====
CREATE TABLE "feedback" (
	"id" serial PRIMARY KEY NOT NULL,
	"sender_account" text NOT NULL,
	"content" text NOT NULL,
	"status" text DEFAULT 'NEW' NOT NULL,
	"handled_by" text,
	"handled_at" timestamp (6) with time zone,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_content_len" CHECK (char_length("feedback"."content") BETWEEN 1 AND 5000),
	CONSTRAINT "feedback_status_check" CHECK ("feedback"."status" IN ('NEW', 'IN_PROGRESS', 'DONE', 'REJECTED')),
	CONSTRAINT "feedback_handled_pair" CHECK (("feedback"."handled_by" IS NULL) = ("feedback"."handled_at" IS NULL))
);
CREATE INDEX "feedback_created_idx" ON "feedback" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
CREATE INDEX "feedback_sender_idx" ON "feedback" USING btree ("sender_account","created_at");
-- ===== 0006_portal_requests.sql =====
CREATE TABLE "portal_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"requester_account" text NOT NULL,
	"requester_name" text NOT NULL,
	"subject" text NOT NULL,
	"detail" text NOT NULL,
	"priority" "RequestPriority" DEFAULT 'MEDIUM' NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"route" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_requests_code_unique" UNIQUE("code")
);
CREATE INDEX "portal_requests_requester_idx" ON "portal_requests" USING btree ("requester_account","submitted_at");
COMMIT;
