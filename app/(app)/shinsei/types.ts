/** Đề nghị gửi từ cổng (prototype, chưa lưu DB): chỉ một loại "Khác" gồm tiêu đề + nội dung */
export type Person = { id: string; name: string; title: string };

/** Danh sách người có thể đặt vào luồng duyệt: khớp danh sách nhân viên của hệ thống Quản lý kho (db/seed.ts) */
export const PEOPLE: Person[] = [
  { id: "tran.thuha", name: "Trần Thu Hà", title: "Nhân viên kho" },
  { id: "nguyen.minhkhoa", name: "Nguyễn Minh Khoa", title: "Nhân viên Hành chính" },
  { id: "do.minhthu", name: "Đỗ Minh Thư", title: "Admin" },
  { id: "le.vanphuc", name: "Lê Văn Phúc", title: "Trưởng kho" },
  { id: "vo.thilan", name: "Võ Thị Lan", title: "Kế toán kho" },
  { id: "hoang.minhtuan", name: "Hoàng Minh Tuấn", title: "Trưởng phòng Hành chính" },
  { id: "dang.quochuy", name: "Đặng Quốc Huy", title: "Trưởng phòng Nhân sự" },
  { id: "pham.quocbao", name: "Phạm Quốc Bảo", title: "Quản lý" },
  { id: "nguyen.thanhson", name: "Nguyễn Thanh Sơn", title: "Giám đốc" },
];

/** Luồng gợi ý: các Approver (xác nhận) rồi đúng một Decider (phê duyệt) ở cuối */
export const DEFAULT_ROUTE: string[] = ["le.vanphuc", "pham.quocbao"];
